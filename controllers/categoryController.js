const Category = require("../models/categorySchema");

/**
 * @desc    Get all active categories for public storefront
 * @route   GET /category/all
 */
const getAllCategories = async (req, res) => {
  try {
    // Only return active categories for general shoppers, sorted newest first
    const categories = await Category.find({ isActive: true }).sort({ createdAt: -1 });
    res.status(200).send(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = {
  getAllCategories,
};