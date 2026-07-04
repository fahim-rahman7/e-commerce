const categorySchema = require("../models/categorySchema");

const createCategory = async (req, res) => {
  const { title,slug } = req.body;
  try {
    if (!title?.trim())
      return res.status(400).send({ message: "Category title is required" });
    if (!slug) return res.status(400).send({ message: "Slug is required" });
    const existingCategory = await categorySchema.find({slug});
    if (existingCategory) return res.status(400).send({ message: "Category Already Exist" });

    
    const category = await categorySchema.create({ title, slug });

    res.status(200).send({ message: "Category created" });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

const getAllCategories = async (req, res) => {
  try {
    const categories = await categorySchema.find({});
    res.status(200).send(categories);
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = { createCategory, getAllCategories };