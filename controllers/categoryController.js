const Category = require("../models/categorySchema");
const redisClient = require("../configs/redisConfig");

/**
 * @desc    Get all active categories for public storefront
 * @route   GET /category/all
 */
const getAllCategories = async (req, res) => {
  const cacheKey = "categories:active";

  try {
    // 1. Read from Redis cache
    const cachedCategories = await redisClient.get(cacheKey);
    if (cachedCategories) {
      return res.status(200).send(JSON.parse(cachedCategories));
    }
 
    // 2. Fetch from MongoDB on cache miss
    const categories = await Category.find({ isActive: true }).sort({ createdAt: -1 });

    // 3. Store in Redis for 24 hours (86400 seconds)
    await redisClient.setEx(cacheKey, 86400, JSON.stringify(categories));

    res.status(200).send(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = {
  getAllCategories,
};