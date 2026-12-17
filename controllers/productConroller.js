const productSchema = require("../models/productSchema");
const categorySchema = require("../models/categorySchema");
const redisClient = require("../configs/redisConfig");

const getProducts = async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;
  const categorySlug = req.query.category || "all";
  const search = req.query.search || "";
  const hasDiscount = req.query.hasDiscount === "true";

  // Build unique key based on query parameters
  const cacheKey = `products:list:page=${page}:limit=${limit}:cat=${categorySlug}:search=${search}:disc=${hasDiscount}`;

  try {
    // 1. Check Redis Cache
    const cachedData = await redisClient.get(cacheKey);
    if (cachedData) {
      console.log("⚡ Cache Hit: Data fetched from Redis");
      return res.status(200).send(JSON.parse(cachedData));
    }

    // 2. Fetch from MongoDB on cache miss
    const matchQuery = { isActive: true };
    if (hasDiscount) matchQuery.discountPercentage = { $gt: 0 };
    if (search) matchQuery.title = { $regex: search, $options: "i" };

    if (categorySlug !== "all") {
      const categoryDoc = await categorySchema.findOne({ slug: categorySlug });
      if (categoryDoc) {
        matchQuery.category = categoryDoc._id;
      } else {
        return res.status(200).send({
          products: [],
          pagination: { limit, totalProducts: 0, page, totalPage: 0, hasNextPage: false, hasPrevPage: false },
        });
      }
    }

    const totalProducts = await productSchema.countDocuments(matchQuery);
    const pipeline = [
      { $match: matchQuery },
      { $lookup: { from: "categories", localField: "category", foreignField: "_id", as: "category" } },
      { $unwind: "$category" },
      { $sort: { createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
    ];

    const products = await productSchema.aggregate(pipeline);
    const totalPage = Math.ceil(totalProducts / limit);

    const responsePayload = {
      products,
      pagination: {
        limit,
        totalProducts,
        page,
        totalPage,
        hasNextPage: totalPage > page,
        hasPrevPage: page > 1,
      },
    };

    // 3. Cache results for 10 minutes (600 seconds)
    await redisClient.setEx(cacheKey, 600, JSON.stringify(responsePayload));
    console.log("🐢 Cache Miss: Fetching from MongoDB...");
    res.status(200).send(responsePayload);
  } catch (error) {
    console.error("Error fetching products:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const getProductDetails = async (req, res) => {
  try {
    const { slug } = req.params;
    const cacheKey = `product:detail:${slug}`;

    // 1. Check Redis Cache
    const cachedProduct = await redisClient.get(cacheKey);
    if (cachedProduct) {
      console.log("⚡ Cache Hit: Data fetched from Redis");
      return res.status(200).send(JSON.parse(cachedProduct));
    }

    // 2. Fetch from MongoDB
    const productDetails = await productSchema
      .findOne({ slug, isActive: true })
      .populate("category", "title slug");

    if (!productDetails) {
      return res.status(404).send({ message: "Product not found" });
    }

    const responsePayload = { productDetails };
    console.log("🐢 Cache Miss: Fetching from MongoDB...");

    // 3. Cache product details for 1 hour (3600 seconds)
    await redisClient.setEx(cacheKey, 3600, JSON.stringify(responsePayload));
    res.status(200).send(responsePayload);
  } catch (error) {
    console.error("Error fetching product details:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = { getProducts, getProductDetails };