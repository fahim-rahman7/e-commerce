const redisClient = require("../configs/redisConfig");

const clearProductCache = async (slug = null) => {
  try {
    // Clear all paginated/filtered listing caches
    const listKeys = await redisClient.keys("products:list:*");
    if (listKeys.length > 0) {
      await redisClient.del(listKeys);
    }

    // Clear specific product detail cache if a slug is provided
    if (slug) {
      await redisClient.del(`product:detail:${slug}`);
    }
  } catch (err) {
    console.error("Redis Invalidation Error:", err);
  }
};

const clearCategoryCache = async () => {
    try {
      await redisClient.del("categories:active");
      // Clear product lists as well since products are queried by category slug
      const productListKeys = await redisClient.keys("products:list:*");
      if (productListKeys.length > 0) {
        await redisClient.del(productListKeys);
      }
    } catch (err) {
      console.error("Redis Category Invalidation Error:", err);
    }
  };

module.exports = { clearProductCache, clearCategoryCache };