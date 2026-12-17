const userSchema = require("../models/userSchema");
const productSchema = require("../models/productSchema");
const categorySchema = require("../models/categorySchema");
const orderSchema = require("../models/orderSchema");
const redisClient = require("../configs/redisConfig");
const { uploadToCloudinary, destroyFromCloudinary } = require("../helpers/utils");
const cartSchema = require("../models/cartSchema");
const { clearProductCache, clearCategoryCache } = require("../helpers/redisHelper");

// ================= 1. DASHBOARD ANALYTICS (PRODUCTION GRADE) =================
const getDashboardStats = async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      productStats,
      orderStatusCounts,
      overallRevenue,
      todayRevenue,
      monthlyRevenue,
      locationBreakdown,
      recentOrders,
      topSellingProducts,
    ] = await Promise.all([
      // 1. Total Registered Standard Users
      userSchema.countDocuments({ role: "user" }),

      // 2. Active Products & Low Stock Variant Count
      productSchema.aggregate([
        {
          $facet: {
            activeCount: [{ $match: { isActive: true } }, { $count: "count" }],
            lowStockCount: [
              { $unwind: "$variants" },
              { $match: { "variants.stock": { $lte: 5 } } },
              { $count: "count" },
            ],
          },
        },
      ]),

      // 3. Order Pipeline Status Breakdown
      orderSchema.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),

      // 4. Overall Revenue & Total Valid Orders (For AOV calculation)
      orderSchema.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $group: { _id: null, total: { $sum: "$totalPrice" }, orderCount: { $sum: 1 } } },
      ]),

      // 5. Today's Revenue
      orderSchema.aggregate([
        { $match: { status: { $ne: "cancelled" }, createdAt: { $gte: startOfToday } } },
        { $group: { _id: null, total: { $sum: "$totalPrice" } } },
      ]),

      // 6. Current Month's Revenue
      orderSchema.aggregate([
        { $match: { status: { $ne: "cancelled" }, createdAt: { $gte: startOfMonth } } },
        { $group: { _id: null, total: { $sum: "$totalPrice" } } },
      ]),

      // 7. Geographic Revenue Breakdown (Inside vs Outside Dhaka)
      orderSchema.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $group: { _id: "$insideDhaka", revenue: { $sum: "$totalPrice" }, totalOrders: { $sum: 1 } } },
      ]),

      // 8. Recent 5 Orders
      orderSchema
        .find()
        .populate("user", "fullName email")
        .sort({ createdAt: -1 })
        .limit(5),

      // 9. Top 5 Best-Selling Products
      orderSchema.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.product",
            totalQuantitySold: { $sum: "$items.quantity" },
            totalRevenue: { $sum: "$items.subtotal" },
          },
        },
        { $sort: { totalQuantitySold: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "products",
            localField: "_id",
            foreignField: "_id",
            as: "product",
          },
        },
        { $unwind: "$product" },
        {
          $project: {
            _id: 1,
            title: "$product.title",
            thumbnail: "$product.thumbnail",
            totalQuantitySold: 1,
            totalRevenue: 1,
          },
        },
      ]),
    ]);

    // Data Transformation
    const totalRev = overallRevenue[0]?.total || 0;
    const totalValidOrders = overallRevenue[0]?.orderCount || 0;
    const averageOrderValue = totalValidOrders > 0 ? Math.round(totalRev / totalValidOrders) : 0;

    const pipelineStatuses = orderStatusCounts.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {});

    const insideDhakaData = locationBreakdown.find((item) => item._id === true);
    const outsideDhakaData = locationBreakdown.find((item) => item._id === false);

    res.status(200).send({
      analytics: {
        totalUsers,
        totalActiveProducts: productStats[0]?.activeCount[0]?.count || 0,
        lowStockVariants: productStats[0]?.lowStockCount[0]?.count || 0,
        orders: {
          total: Object.values(pipelineStatuses).reduce((a, b) => a + b, 0),
          pending: pipelineStatuses.pending || 0,
          confirmed: pipelineStatuses.confirmed || 0,
          shipped: pipelineStatuses.shipped || 0,
          delivered: pipelineStatuses.delivered || 0,
          cancelled: pipelineStatuses.cancelled || 0,
        },
        revenue: {
          total: totalRev,
          today: todayRevenue[0]?.total || 0,
          monthly: monthlyRevenue[0]?.total || 0,
          averageOrderValue,
        },
        regionalSales: {
          insideDhaka: {
            revenue: insideDhakaData?.revenue || 0,
            orders: insideDhakaData?.totalOrders || 0,
          },
          outsideDhaka: {
            revenue: outsideDhakaData?.revenue || 0,
            orders: outsideDhakaData?.totalOrders || 0,
          },
        },
      },
      topSellingProducts,
      recentOrders,
    });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};
// ================= 2. CATEGORY MANAGEMENT =================
const createCategory = async (req, res) => {
  try {
    const { title, slug, isActive } = req.body;
    const thumbnail = req.files?.thumbnail;

    if (!title?.trim()) return res.status(400).send({ message: "Category title is required." });
    if (!slug?.trim()) return res.status(400).send({ message: "Category slug is required." });
    if (!thumbnail || thumbnail.length === 0) return res.status(400).send({ message: "Category thumbnail is required." });

    const formattedSlug = slug.trim().toLowerCase();
    const existingCategory = await categorySchema.findOne({ slug: formattedSlug });
    if (existingCategory) return res.status(409).send({ message: "Category slug already exists." });

    const thumbnailUrl = await uploadToCloudinary({
      mimetype: thumbnail[0].mimetype,
      imgBuffer: thumbnail[0].buffer,
    });

    const category = await categorySchema.create({
      title: title.trim(),
      slug: formattedSlug,
      thumbnail: thumbnailUrl,
      isActive: isActive !== undefined ? (isActive === "true" || isActive === true) : true,
    });
    // Invalidate Category Cache
    await clearCategoryCache();

    res.status(201).send({ message: "Category created successfully.", category });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

const updateCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, slug, isActive } = req.body;
    const thumbnail = req.files?.thumbnail;

    const categoryData = await categorySchema.findById(id);
    if (!categoryData) return res.status(404).send({ message: "Category not found." });

    if (title) categoryData.title = title.trim();
    if (isActive !== undefined) categoryData.isActive = (isActive === "true" || isActive === true);

    if (slug) {
      const formattedSlug = slug.trim().toLowerCase();
      if (formattedSlug !== categoryData.slug) {
        const slugExists = await categorySchema.findOne({ slug: formattedSlug, _id: { $ne: id } });
        if (slugExists) return res.status(409).send({ message: "Category slug is already in use." });
        categoryData.slug = formattedSlug;
      }
    }

    if (thumbnail && thumbnail.length > 0) {
      if (categoryData.thumbnail) destroyFromCloudinary(categoryData.thumbnail);
      const newThumbnailUrl = await uploadToCloudinary({
        mimetype: thumbnail[0].mimetype,
        imgBuffer: thumbnail[0].buffer,
      });
      categoryData.thumbnail = newThumbnailUrl;
    }

    await categoryData.save();
    
    // Invalidate Category Cache
    await clearCategoryCache();

    res.status(200).send({ message: "Category updated successfully.", categoryData });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const categoryData = await categorySchema.findById(id);
    if (!categoryData) return res.status(404).send({ message: "Category not found." });

    if (categoryData.thumbnail) destroyFromCloudinary(categoryData.thumbnail);
    await categorySchema.findByIdAndDelete(id);

  // Invalidate Category Cache
    await clearCategoryCache();

    res.status(200).send({ message: "Category deleted successfully." });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

// ================= 3. PRODUCT MANAGEMENT =================
const createProduct = async (req, res) => {
  try {
    const { title, slug, description, category, price, discountPercentage, variants, tags, isActive } = req.body;
    const thumbnail = req.files?.thumbnail;
    const images = req.files?.images;

    if (!title) return res.status(400).send({ message: "Product title is required" });
    if (!slug) return res.status(400).send({ message: "Slug is required" });

    const isSlugExist = await productSchema.findOne({ slug: slug.toLowerCase() });
    if (isSlugExist) return res.status(400).send({ message: "Slug already exists" });

    if (!description) return res.status(400).send({ message: "Product Description is required" });
    if (!category) return res.status(400).send({ message: "Product Category is required" });

    const isCategoryExist = await categorySchema.findById(category);
    if (!isCategoryExist) return res.status(400).send({ message: "Invalid Category" });
    if (!price) return res.status(400).send({ message: "Product Price is required" });

    if (!variants) return res.status(400).send({ message: "Product variants are required." });
    let variantsData;
    try {
      variantsData = JSON.parse(variants);
    } catch (e) {
      return res.status(400).send({ message: "Invalid JSON format for variants." });
    }

    if (!Array.isArray(variantsData) || variantsData.length === 0) {
      return res.status(400).send({ message: "Minimum 1 variant is required." });
    }

    const skus = variantsData.map((v) => v.sku);
    if (new Set(skus).size !== skus.length) return res.status(400).send({ message: "SKUs must be unique" });

    const isSkuDuplicateInDb = await productSchema.findOne({ "variants.sku": { $in: skus } });
    if (isSkuDuplicateInDb) return res.status(400).send({ message: "One or more SKUs are already assigned to another product." });

    if (!thumbnail || thumbnail.length === 0) return res.status(400).send({ message: "Product thumbnail is required" });
    if (!images || images.length === 0) return res.status(400).send({ message: "Product images are required" });

    const thumbnailUrl = await uploadToCloudinary({ mimetype: thumbnail[0].mimetype, imgBuffer: thumbnail[0].buffer });
    const imagesUrls = await Promise.all(
      images.map((item) => uploadToCloudinary({ mimetype: item.mimetype, imgBuffer: item.buffer }))
    );

    const productData = await productSchema.create({
      title,
      slug: slug.toLowerCase(),
      description,
      category,
      price,
      discountPercentage,
      variants: variantsData,
      tags,
      isActive,
      thumbnail: thumbnailUrl,
      images: imagesUrls,
    });

    try {
      await clearProductCache(); // Invalidates all list caches
    } catch (err) {
      console.error("Redis Error:", err);
    }

    res.status(200).send({ message: "Product created successfully", productData });
  } catch (error) {
    res.status(500).send({ message: error.message });
  } 
};

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      category,
      price,
      discountPercentage,
      variants,
      tags,
      isActive,
      deletedImages,
      slug: newSlug,
    } = req.body;

    // 1. Safely extract optional file uploads
    const thumbnail = req.files?.thumbnail;
    const images = req.files?.images;

    // 2. Fetch target product by ID
    const productData = await productSchema.findById(id);
    if (!productData) {
      return res.status(404).send({ message: "Product not found." });
    }

    // 3. Handle slug update checks
    if (newSlug && newSlug !== productData.slug) {
      const existingSlug = await productSchema.findOne({
        slug: newSlug,
        _id: { $ne: productData._id },
      });
      if (existingSlug) {
        return res.status(400).send({ message: "Slug is already taken." });
      }
      productData.slug = newSlug;
    }

    // 4. Update basic fields
    if (title) productData.title = title;
    if (description) productData.description = description;
    if (category) productData.category = category;
    if (price) productData.price = price;
    if (discountPercentage !== undefined) productData.discountPercentage = discountPercentage;
    if (isActive !== undefined) productData.isActive = isActive === "true" || isActive === true;

    // 5. Parse tags safely
    if (tags) {
      let tagsData = typeof tags === "string" ? JSON.parse(tags) : tags;
      if (Array.isArray(tagsData)) productData.tags = tagsData;
    }

    // 6. Parse and validate variants
    if (variants) {
      let variantsData = typeof variants === "string" ? JSON.parse(variants) : variants;
      const skus = variantsData.map((v) => v.sku);
      const isSkuDuplicate = await productSchema.findOne({
        _id: { $ne: productData._id },
        "variants.sku": { $in: skus },
      });
      if (isSkuDuplicate) {
        return res.status(400).send({ message: "SKUs already exist in database." });
      }
      productData.variants = variantsData;
    }

    // 7. Update thumbnail ONLY if a new file was uploaded
    if (thumbnail && Array.isArray(thumbnail) && thumbnail.length > 0) {
      if (productData.thumbnail) {
          destroyFromCloudinary(productData.thumbnail);
      }
      productData.thumbnail = await uploadToCloudinary({
        mimetype: thumbnail[0].mimetype,
        imgBuffer: thumbnail[0].buffer,
      });
    }

    // 8. Delete requested gallery images
    if (deletedImages) {
      let imagesToDelete = typeof deletedImages === "string" ? JSON.parse(deletedImages) : deletedImages;
      if (Array.isArray(imagesToDelete)) {
        for (const url of imagesToDelete) {
          if (productData.images.includes(url)) {
            await destroyFromCloudinary(url);
            productData.images = productData.images.filter((img) => img !== url);
          }
        }
      }
    }

    // 9. Upload new gallery images ONLY if uploaded
    if (images && Array.isArray(images) && images.length > 0) {
      const newUrls = await Promise.all(
        images.map((item) =>
          uploadToCloudinary({ mimetype: item.mimetype, imgBuffer: item.buffer })
        )
      );
      productData.images.push(...newUrls);
    }

    await productData.save();

    await clearProductCache(productData.slug); // Invalidates list caches and product detail cache
    
    res.status(200).send({ message: "Product updated successfully", productData });
  } catch (error) {
    console.error("Update product error:", error);
    res.status(500).send({ message: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await productSchema.findById(id);
    if (!product) return res.status(404).send({ message: "Product not found" });

    if (product.thumbnail) destroyFromCloudinary(product.thumbnail);
    if (product.images?.length > 0) {
      product.images.forEach((img) => destroyFromCloudinary(img));
    }

    await productSchema.findByIdAndDelete(id);

    try {
      await clearProductCache(product.slug); // Invalidates list caches and product detail cache
    } catch (err) {
      console.error("Redis Error:", err);
    }

    res.status(200).send({ message: "Product deleted successfully" });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

// ================= 4. CART & ABANDONED CART MONITORING =================
const getAllCartsAdmin = async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 10;
      const skip = (page - 1) * limit;
  
      const totalCarts = await cartSchema.countDocuments({ "items.0": { $exists: true } });
      const carts = await cartSchema
        .find({ "items.0": { $exists: true } }) // Only fetch carts that contain at least 1 item
        .populate("user", "fullName email phone")
        .populate("items.product", "title thumbnail price slug")
        .sort({ updatedAt: -1 }) // Show recently updated carts first
        .skip(skip)
        .limit(limit);
  
      res.status(200).send({
        carts,
        pagination: {
          page,
          limit,
          totalCarts,
          totalPages: Math.ceil(totalCarts / limit),
        },
      });
    } catch (error) {
      res.status(500).send({ message: error.message });
    }
  };
 
// ================= 5. ORDER MANAGEMENT =================
const getAllOrdersAdmin = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    const { status } = req.query;

    const filter = {};
    if (status && status.toLowerCase() !== "all") {
      filter.status = status.toLowerCase();
    }
    const totalOrders = await orderSchema.countDocuments(filter);
    const orders = await orderSchema
      .find(filter)
      .populate("user", "fullName email phone")
      .populate("items.product", "title thumbnail price")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    res.status(200).send({
      orders,
      pagination: { page, limit, totalOrders, totalPages: Math.ceil(totalOrders / limit) },
    });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ["pending","confirmed","shipped","delivered","cancelled",];

    if (!allowed.includes(status)) return res.status(400).send({ message: "Invalid status" });

    const updatedOrder = await orderSchema.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
    if (!updatedOrder) return res.status(404).send({ message: "Order not found" });

    res.status(200).send({ message: "Order status updated", order: updatedOrder });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

// ================= 6. USER MANAGEMENT =================
const getAllUsers = async (req, res) => {
    try {
      const page = parseInt(req.query.page, 10) || 1;
      const limit = parseInt(req.query.limit, 10) || 10;
      const skip = (page - 1) * limit;
      const { verified, role } = req.query;
  
      // Dynamic Filter Query
      const filter = {};
      if (verified && verified.toLowerCase() !== "all") {
        filter.isVerified = verified === "true";
      }
      if (role && role.toLowerCase() !== "all") {
        filter.role = role.toLowerCase();
      }
  
      // Accurate count matching the filter
      const totalUsers = await userSchema.countDocuments(filter);
  
      const users = await userSchema
        .find(filter)
        .select("-password") // Exclude password hash
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);
  
      const totalPages = Math.ceil(totalUsers / limit);
  
      res.status(200).send({
        users,
        pagination: {
          page,
          limit,
          totalUsers,
          totalPages,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      });
    } catch (error) {
      res.status(500).send({ message: error.message });
    }
  };

const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!["user", "admin", "moderator"].includes(role)) return res.status(400).send({ message: "Invalid role" });

    const updatedUser = await userSchema.findByIdAndUpdate(id, { role }, { new: true }).select("-password");
    res.status(200).send({ message: "Role updated", user: updatedUser });
  } catch (error) {
    res.status(500).send({ message: error.message });
  }
};

module.exports = {
  getDashboardStats,
  createCategory,
  updateCategory,
  deleteCategory,
  createProduct,
  updateProduct,
  deleteProduct,
  getAllCartsAdmin,
  getAllOrdersAdmin,
  updateOrderStatus,
  getAllUsers,
  updateUserRole,
};