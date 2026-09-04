const productSchema = require("../models/productSchema");
const categorySchema = require("../models/categorySchema");

/**
 * @desc    Get all active products with pagination, search, and category filtering
 * @route   GET /product/all
 */
const getProducts = async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  const categorySlug = req.query.category;
  const search = req.query.search;
  const hasDiscount = req.query.hasDiscount === "true";

  try {
    // Standardize public match query
    const matchQuery = { isActive: true };

    if (hasDiscount) {
      matchQuery.discountPercentage = { $gt: 0 };
    }

    if (search) {
      matchQuery.title = { $regex: search, $options: "i" };
    }

    // Resolve category slug to ID
    if (categorySlug) {
      const categoryDoc = await categorySchema.findOne({ slug: categorySlug });
      if (categoryDoc) {
        matchQuery.category = categoryDoc._id;
      } else {
        return res.status(200).send({
          products: [],
          pagination: {
            limit,
            totalProducts: 0,
            page,
            totalPage: 0,
            hasNextPage: false,
            hasPrevPage: false,
          },
        });
      }
    }

    const totalProducts = await productSchema.countDocuments(matchQuery);

    const pipeline = [
      { $match: matchQuery },
      {
        $lookup: {
          from: "categories",
          localField: "category",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: "$category" },
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
    ];

    const products = await productSchema.aggregate(pipeline);
    const totalPage = Math.ceil(totalProducts / limit);

    res.status(200).send({
      products,
      pagination: {
        limit,
        totalProducts,
        page,
        totalPage,
        hasNextPage: totalPage > page,
        hasPrevPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

/**
 * @desc    Get single product details by slug
 * @route   GET /product/:slug
 */
const getProductDetails = async (req, res) => {
  try {
    const { slug } = req.params;

    const productDetails = await productSchema
      .findOne({ slug, isActive: true })
      .populate("category", "title slug");

    if (!productDetails) {
      return res.status(404).send({ message: "Product not found" });
    }

    res.status(200).send({ productDetails });
  } catch (error) {
    console.error("Error fetching product details:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = {
  getProducts,
  getProductDetails,
};