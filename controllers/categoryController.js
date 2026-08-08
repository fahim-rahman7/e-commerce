const Category = require("../models/categorySchema");
const { uploadToCloudinary, destroyFromCloudinary } = require("../helpers/utils");

/**
 * @desc    Create a new category
 * @route   POST /category/create
 */
const createCategory = async (req, res) => {
  try {
    const { title, slug, isActive } = req.body;
    const thumbnail = req.files?.thumbnail;

    // 1. Validation
    if (!title?.trim()) {
      return res.status(400).send({ message: "Category title is required." });
    }
    if (!slug?.trim()) {
      return res.status(400).send({ message: "Category slug is required." });
    }
    if (!thumbnail || thumbnail.length === 0) {
      return res.status(400).send({ message: "Category thumbnail is required." });
    }

    // 2. Standardize slug
    const formattedSlug = slug.trim().toLowerCase();

    // 3. Check for duplicate slug
    const existingCategory = await Category.findOne({ slug: formattedSlug });
    if (existingCategory) {
      return res.status(409).send({ message: "Category slug already exists." });
    }

    // 4. Upload Thumbnail to Cloudinary
    const thumbnailUrl = await uploadToCloudinary({
      mimetype: thumbnail[0].mimetype,
      imgBuffer: thumbnail[0].buffer,
    });

    // 5. Create Category in DB
    const category = await Category.create({ 
      title: title.trim(), 
      slug: formattedSlug,
      thumbnail: thumbnailUrl,
      // Handle boolean conversion if form-data sends it as a string
      isActive: isActive !== undefined ? (isActive === "true" || isActive === true) : true
    });

    res.status(201).send({ message: "Category created successfully.", category });
  } catch (error) {
    console.error("Error creating category:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

/**
 * @desc    Get all categories
 * @route   GET /category/all
 */
const getAllCategories = async (req, res) => {
  try {
    // Sort by newest first
    const categories = await Category.find({}).sort({ createdAt: -1 });
    res.status(200).send(categories);
  } catch (error) {
    console.error("Error fetching categories:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

/**
 * @desc    Update a category
 * @route   PUT /category/update/:id
 */
const updateCategory = async (req, res) => {
  try {
    // Note: It is safer to update by ID rather than slug, just in case the slug is what we are changing.
    const { id } = req.params;
    const { title, slug, isActive } = req.body;
    const thumbnail = req.files?.thumbnail;

    // 1. Find the existing category
    const categoryData = await Category.findById(id);
    if (!categoryData) {
      return res.status(404).send({ message: "Category not found." });
    }

    // 2. Update text/boolean fields
    if (title) categoryData.title = title.trim();
    if (isActive !== undefined) {
      categoryData.isActive = (isActive === "true" || isActive === true);
    }

    // 3. Handle slug update and check for uniqueness among OTHER categories
    if (slug) {
      const formattedSlug = slug.trim().toLowerCase();
      
      if (formattedSlug !== categoryData.slug) {
        const slugExists = await Category.findOne({ 
          slug: formattedSlug, 
          _id: { $ne: id } // Exclude the current category ID from the search
        });
        
        if (slugExists) {
          return res.status(409).send({ message: "Category slug is already in use." });
        }
        categoryData.slug = formattedSlug;
      }
    }

    // 4. Handle Thumbnail Update
    if (thumbnail && thumbnail.length > 0) {
      // Destroy the old thumbnail from Cloudinary
      if (categoryData.thumbnail) {
        destroyFromCloudinary(categoryData.thumbnail); 
      }

      // Upload the new thumbnail
      const newThumbnailUrl = await uploadToCloudinary({
        mimetype: thumbnail[0].mimetype,
        imgBuffer: thumbnail[0].buffer,
      });

      // Update the URL in the database document
      categoryData.thumbnail = newThumbnailUrl;
    }

    // 5. Save the updated category
    await categoryData.save();

    res.status(200).send({ message: "Category updated successfully.", categoryData });
  } catch (error) {
    console.error("Error updating category:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

/**
 * @desc    Delete a category
 * @route   DELETE /category/delete/:id
 */
const deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Find the category first so we can access its thumbnail URL
    const categoryData = await Category.findById(id);
    if (!categoryData) {
      return res.status(404).send({ message: "Category not found." });
    }

    // 2. Delete the thumbnail from Cloudinary to free up storage space
    if (categoryData.thumbnail) {
      destroyFromCloudinary(categoryData.thumbnail);
    }

    // 3. Delete the category from the database
    await Category.findByIdAndDelete(id);

    res.status(200).send({ message: "Category deleted successfully." });
  } catch (error) {
    console.error("Error deleting category:", error);
    res.status(500).send({ message: "Internal Server Error." });
  }
};

module.exports = { 
  createCategory, 
  getAllCategories, 
  updateCategory, 
  deleteCategory 
};