const { default: mongoose } = require("mongoose");
const { isValidId } = require("../helpers/utils");
const cartSchema = require("../models/cartSchema");
const productSchema = require("../models/productSchema");

const addToCart = async (req, res) => {
    try {
        const { productId, sku, quantity } = req.body; // Note: 'productId' variable here can contain your slug string
        if (!productId || !sku || !quantity) {
            return res.status(400).send({ message: "Invalid request data" });
        }
        
        // Find the product by slug (since your route passes a slug) or fallback to _id if it's an ObjectId
        let productData;
        if (productId.match(/^[0-9a-fA-F]{24}$/)) {
            productData = await productSchema.findById(productId);
        } else {
            productData = await productSchema.findOne({ slug: productId });
        }

        if (!productData) {
            return res.status(404).send({ message: "Product not found" });
        }

        const discountedPriceOfAProduct = productData.price - (productData.price * productData.discountPercentage / 100);
        const subtotal = discountedPriceOfAProduct * quantity;

        const existingCart = await cartSchema.findOne({ user: req.user._id });

        if (existingCart) {
           const duplicateSku = existingCart.items.some((product_item) => product_item.sku === sku);
           if (duplicateSku) {
               return res.status(400).send({ message: "This Product already exists in the Cart" });
           }
           
            existingCart.items.push({
                product: productData._id, // Save the actual MongoDB ObjectId reference in the cart
                sku,
                quantity,
                subtotal
            });
            await existingCart.save();
            return res.status(200).send({ message: "Cart updated successfully", cartData: existingCart });

        } else {
            const cartData = new cartSchema({
                user: req.user._id,
                items: [{
                    product: productData._id, // Save the actual MongoDB ObjectId reference in the cart
                    sku,
                    quantity,
                    subtotal
                }]
            });
            await cartData.save();
            return res.status(201).send({ message: "Product added to cart", cartData });
        }
        
    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Server Error." });
    }
};

const getCart = async (req, res) => {
    try {
        // Use findOne instead of find, and populate the product details
        const cart = await cartSchema
            .findOne({ user: req.user._id })
            .populate("items.product", "title thumbnail images price discountPercentage"); // Fetching specific fields for performance
            
        if (!cart) {
            return res.status(200).send({ cartData: { items: [], totalItems: 0 } });
        }
        
        res.status(200).send({ cartData: cart });
    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Server Error" });
    }
};

const updateCart = async (req, res) => {
    try {
        const { productId, itemId, quantity } = req.body;
        if (quantity < 1) return res.status(400).send({ message: "Quantity Must Be More Than 1" });
        if (!productId || !itemId || !quantity) return res.status(400).send({ message: "Invalid Request" });
        if (!isValidId([productId, itemId])) return res.status(400).send({ message: "Invalid Request" });
        
        const productData = await productSchema.findById(productId);

        const discountedPriceOfAProduct = productData.price - (productData.price * productData.discountPercentage / 100);
        const subtotal = discountedPriceOfAProduct * quantity;
        
        const updatedCart = await cartSchema.findOneAndUpdate(
            { user: req.user._id, "items._id": itemId },
            { $set: { "items.$.quantity": quantity, "items.$.subtotal": subtotal } },
            { returnDocument: "after" }
        ).populate("items.product", "title thumbnail images price discountPercentage"); // Populate here too

        updatedCart.totalItems = updatedCart.items.reduce(
            (acc, item) => acc + item.quantity,
            0
        );
        await updatedCart.save();

        res.status(200).send({ cartData: updatedCart }); 
    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Server Error" });
    }
};

const removeFromCart = async (req, res) => {
    try {
        // Fallback to query params just in case body is empty on DELETE
        const itemId = req.body?.itemId || req.query?.itemId;
        const productId = req.body?.productId || req.query?.productId;
        const sku = req.body?.sku || req.query?.sku;

        const cart = await cartSchema.findOne({ user: req.user._id });
        if (!cart) {
            return res.status(404).send({ message: "Cart not found" });
        }

        const initialLength = cart.items.length;
        
        cart.items = cart.items.filter((item) => {
            if (itemId) return item._id.toString() !== itemId.toString();
            if (productId && sku) return !(item.product.toString() === productId && item.sku === sku);
            if (productId) return item.product.toString() !== productId;
            if (sku) return item.sku !== sku;
            return true;
        });

        if (cart.items.length === initialLength) {
            return res.status(404).send({ message: "Item not found in cart" });
        }

        cart.totalItems = cart.items.reduce((acc, item) => acc + item.quantity, 0);
        await cart.save();

        const updatedCart = await cartSchema
            .findOne({ user: req.user._id })
            .populate("items.product", "title thumbnail images price discountPercentage slug");

        return res.status(200).send({ 
            message: "Item removed from cart successfully", 
            cartData: updatedCart || { items: [], totalItems: 0 } 
        });

    } catch (error) {
        console.log(error);
        res.status(500).send({ message: "Internal Server Error" });
    }
};
module.exports = { addToCart, getCart, updateCart, removeFromCart }; 