const { uploadToCloudinary, destroyFromCloudinary } = require("../helpers/utils");
const categorySchema = require("../models/categorySchema");
const productSchema = require("../models/productSchema");
const redisClient = require("../configs/redisConfig");

const createProduct = async (req, res) => {
  try {
    const {
      title,
      slug,
      description,
      category,
      price,
      discountPercentage,
      variants,
      tags,
      isActive,
    } = req.body;
    
    const thumbnail = req.files?.thumbnail;
    const images = req.files?.images;

    if (!title)
      return res.status(400).send({ message: "Product title is required" });
    if (!slug) return res.status(400).send({ message: "Slug is required" });
    const isSlugExist = await productSchema.findOne({
      slug: slug.toLowerCase(),
    });
    if (isSlugExist)
      return res.status(400).send({ message: "Slug already exist" });
    if (!description)
      return res
        .status(400)
        .send({ message: "Product Description is required" });
    if (!category)
      return res.status(400).send({ message: "Product Category is required" });
    const isCategoryExist = await categorySchema.findById(category);
    if (!isCategoryExist)
      return res.status(400).send({ message: "Invalid Category" });
    if (!price)
      return res.status(400).send({ message: "Product Price is required" });

    // Validation of product variants

   // Validation of product variants

// 1. Check if variants even exists in the request body first
if (!variants) {
  return res.status(400).send({ message: "Product variants are required." });
}

let variantsData;
try {
  // 2. Safely parse the JSON data
  variantsData = JSON.parse(variants); 
} catch (parseError) {
  // If the formatting is broken or invalid JSON, catch it here cleanly
  return res.status(400).send({ message: "Invalid JSON format for variants." });
}

// 3. Keep your existing structure checks intact
if (!Array.isArray(variantsData) || variantsData.length === 0)
  return res
    .status(400)
    .send({ message: "Minimum 1 variant is required." });

for (const variant of variantsData) {
  if (!variant.sku)
    return res.status(400).send({ message: "SKU is required." });
  if (!variant.color)
    return res.status(400).send({ message: "Color is required." });
  if (!variant.size)
    return res.status(400).send({ message: "Size is required." });
  if (!variant.stock || variant.stock < 1)
    return res
      .status(400)
      .send({ message: "Stock is required and must be more than 0" });
}
 
    const skus = variantsData.map((v) => v.sku);
    if (new Set(skus).size !== skus.length)
      return res.status(400).send({ message: "SUK must unique" });

    // NEW: Check if any of these SKUs already exist anywhere in MongoDB
const isSkuDuplicateInDb = await productSchema.findOne({
  "variants.sku": { $in: skus }
});

if (isSkuDuplicateInDb) {
  return res.status(400).send({ 
    message: "One or more SKUs are already assigned to another product in the database." 
  });
}


    // Images validation and upload

    if (!thumbnail || thumbnail.length === 0)
      return res.status(400).send({ message: "Product thumbnail is required" });
    if (!images || images.length === 0)
      return res.status(400).send({ message: "Product images are required" });

    const thumbnailUrl = await uploadToCloudinary({
      mimetype: thumbnail[0].mimetype,
      imgBuffer: thumbnail[0].buffer,
    });

    const imgsRes = images.map(async (item) => {
      return uploadToCloudinary({
        mimetype: item.mimetype,
        imgBuffer: item.buffer,
      });
    });
    const imagesUrls = await Promise.all(imgsRes);

    const productData = await productSchema.create({
      title,
      slug,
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

    // <-- 2. INVALIDATE THE CACHE HERE -->
    // Delete the cache key holding your product lists so that the next GET request 
    // forces a fresh pull from MongoDB, including this new product.
    try {
      await redisClient.del("products:all");
      console.log("Redis Cache Invalidated: 'products:all' deleted.");
    } catch (redisError) {
      // We wrap this in a separate try/catch so that if Redis encounters an issue, 
      // it doesn't break the entire request or fail the HTTP response.
      console.error("Failed to delete Redis cache:", redisError);
    }

    res
      .status(200)
      .send({ message: "Product created successfully", productData });
  } catch (error) {
    console.log(error);
  }
};

const getProduct = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = limit * (page - 1);
  const categorySlug = req.query.category; // Category arrives as a slug
  const search = req.query.search;
  
  const hasDiscount = req.query.hasDiscount === "true"; 

  try {
    const matchQuery = { isActive: true };
    
    if (hasDiscount) {
      matchQuery.discountPercentage = { $gt: 0 }; 
    }
    
    if (search) {
      matchQuery.title = { $regex: search, $options: "i" };
    }

    // 1. CRITICAL FIX: Resolve category slug to ID before counting
    if (categorySlug) {
      const categoryDoc = await categorySchema.findOne({ slug: categorySlug });
      if (categoryDoc) {
        // Add the resolved Category ObjectId to the match query
        matchQuery.category = categoryDoc._id; 
      } else {
        // If category doesn't exist, return empty pagination state immediately
        return res.status(200).send({
          products: [],
          pagination: { limit, totalProducts: 0, page, totalPage: 0, hasNextPage: false, hasPrevPage: false }
        });
      }
    }

    // 2. Count documents using the precise matchQuery (now includes category filter)
    let totalProducts = await productSchema.countDocuments(matchQuery);

    const pipeline = [
      { $match: matchQuery }, // Apply exact match query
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
      { $limit: limit }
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
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
}

const getProductDetails = async (req, res) => {
  try {
    const {slug} = req.params;
    
    const productDetails = await productSchema.findOne({ slug, isActive: true }).populate("category", "title")
    if(!productDetails) return res.status(404).send({message: "Product not found"})
    
      res.status(200).send({productDetails})
  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
}

const updateProduct = async (req, res) => {
  try {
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
      slug: newSlug, // 1. Extract new slug from req.body
    } = req.body;
 
    const {slug} = req.params;

    const thumbnail = req.files?.thumbnail;
    const images = req.files?.images;


    const productData = await productSchema.findOne({slug});
    console.log(productData);
    
    if (!productData) {
      return res.status(404).send({ message: "Product not found." });
    }

    // 2. Handle Slug Update and Unique Validation
    if (newSlug && newSlug !== productData.slug) {
      const existingSlugProduct = await productSchema.findOne({ 
        slug: newSlug, 
        _id: { $ne: productData._id } 
      });

      if (existingSlugProduct) {
        return res.status(400).send({ message: "Slug is already taken by another product." });
      }
      productData.slug = newSlug;
    }

    if (title) productData.title = title;
    if (description) productData.description = description;
    if (category) productData.category = category;
    if (price) productData.price = price;
    if (discountPercentage) productData.discountPercentage = discountPercentage;
    if (isActive !== undefined) productData.isActive = isActive === "true";


    if (tags) {
      let tagsData = tags;
      // If it arrives as a JSON string from Postman form-data, safely parse it
      if (typeof tags === "string") {
        try {
          tagsData = JSON.parse(tags);
        } catch (e) {
          return res.status(400).send({ message: "Invalid JSON format for tags." });
        }
      }
      if (Array.isArray(tagsData)) {
        productData.tags = tagsData;
      }
    }

    if(variants){

      let variantsData;

        try {
        // 2. Safely parse the JSON data
          variantsData = JSON.parse(variants); 
          } catch (parseError) {
          // If the formatting is broken or invalid JSON, catch it here cleanly
        return res.status(400).send({ message: "Invalid JSON format for variants." });
}

    // 3. Keep your existing structure checks intact
       if (!Array.isArray(variantsData) || variantsData.length === 0 )
       return res
      .status(400)
      .send({ message: "Minimum 1 variant is required." });

        for (const variant of variantsData) {
        if (!variant.sku)
        return res.status(400).send({ message: "SKU is required." });
        if (!variant.color)
        return res.status(400).send({ message: "Color is required." });
        if (!variant.size)
        return res.status(400).send({ message: "Size is required." });
        if (!variant.stock || variant.stock < 1)
        return res
      .status(400)
      .send({ message: "Stock is required and must be more than 0" });
}

    const skus = variantsData.map((v) => v.sku);
    if (new Set(skus).size !== skus.length)
      return res.status(400).send({ message: "SUK must unique" });

// FIX: Look for duplicate SKUs in OTHER products, ignoring this current product's ID    
      const isSkuDuplicateInDb = await productSchema.findOne({
      _id: { $ne: productData._id }, // $ne means "Not Equal"
      "variants.sku": { $in: skus }
    });

if (isSkuDuplicateInDb) {
  return res.status(400).send({ 
    message: "One or more SKUs are already assigned to another product in the database." 
  });
}

  productData.variants = variantsData

  }


   // 3. Handle Thumbnail Update
   if (thumbnail && thumbnail.length > 0) {
    // Delete the old thumbnail from Cloudinary if it exists
    if (productData.thumbnail) {
      destroyFromCloudinary(productData.thumbnail);
    }

    // Upload the new thumbnail
    const newThumbnailUrl = await uploadToCloudinary({
      mimetype: thumbnail[0].mimetype,
      imgBuffer: thumbnail[0].buffer,
    });

    // Save the new URL to the product object
    productData.thumbnail = newThumbnailUrl;
  }

  // A. Process Deletions first
  if (deletedImages) {
    let imagesToDelete = deletedImages;
    
    // Safely parse if it comes as a JSON string array from Postman form-data
    if (typeof deletedImages === "string") {
      try {
        imagesToDelete = deletedImages.trim().startsWith("[") 
          ? JSON.parse(deletedImages) 
          : [deletedImages.trim()];
      } catch (e) {
        return res.status(400).send({ message: "Invalid JSON format for deletedImages." });
      }
    }

    if (Array.isArray(imagesToDelete) && imagesToDelete.length > 0) {
      imagesToDelete.forEach((urlToDestroy) => {
        // Only trigger deletion if the image actually belongs to this product
        if (productData.images.includes(urlToDestroy)) {
          destroyFromCloudinary(urlToDestroy);
          // Remove it from the local document array
          productData.images = productData.images.filter((img) => img !== urlToDestroy);
        }
      });
    }
  }

  // B. Process Appending New Images
  if (images && images.length > 0) {
    // Calculate total potential images to avoid exceeding your schema expectations
    const totalResultingCount = productData.images.length + images.length;
    if (totalResultingCount > 4) {
      return res.status(400).send({ 
        message: `Upload failed. A product can have a maximum of 4 images. This product already has ${productData.images.length} retained images.` 
      });
    }

    // Upload new images to Cloudinary
    const uploadPromises = images.map(async (item) => {
      return uploadToCloudinary({
        mimetype: item.mimetype,
        imgBuffer: item.buffer,
      });
    });
    const newImagesUrls = await Promise.all(uploadPromises);

    // CRITICAL: Push new URLs into the existing array instead of overwriting it
    productData.images.push(...newImagesUrls);
  }

await productData.save();

  res.status(200).send({message:"Product Updated", productData})

  } catch (error) {
    console.log(error);
    res.status(500).send({ message: "Internal Server Error." });
  }
}
module.exports = { createProduct, getProduct, getProductDetails, updateProduct };