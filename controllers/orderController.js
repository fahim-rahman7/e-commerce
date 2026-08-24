const cartSchema = require("../models/cartSchema");
const orderSchema = require("../models/orderSchema");
const productSchema = require("../models/productSchema");
const { processOrder } = require("../services/orderService");

// Controller 1: Regular Cart Checkout
const cartCheckout = async (req, res) => {
    const { cartId, paymentType, shippingAddress, insideDhaka } = req.body;
  
    if (!cartId || !paymentType || !shippingAddress || insideDhaka === undefined) {
      return res.status(400).json({ message: "All fields are required for cart checkout." });
    }
  
    try {
      const cart = await cartSchema.findById(cartId).populate("items.product");
      if (!cart || !cart.items.length) {
        return res.status(400).json({ message: "Cart is empty or invalid." });
      }
  
      const formattedItems = cart.items.map((item) => ({
        product: item.product._id,
        title: item.product.title,
        sku: item.sku || item.product.sku || `SKU-${item.product._id}`,
        quantity: item.quantity,
        subtotal: item.subtotal,
      }));
  
      const result = await processOrder({
        user: req.user,
        items: formattedItems,
        shippingAddress,
        insideDhaka,
        paymentType,
      });
  
      // Clear backend cart after successfully staging order
      await cartSchema.findByIdAndDelete(cartId);
  
      return res.status(200).json(result);
    } catch (error) {
      console.error("Cart Checkout Error:", error);
      return res.status(500).json({ message: "Server error during cart checkout." });
    }
  };
  
  // Controller 2: Direct "Buy Now" Checkout
  const directCheckout = async (req, res) => {
    const { productId, quantity, sku, paymentType, shippingAddress, insideDhaka } = req.body;
  
    if (!productId || !quantity || !paymentType || !shippingAddress || insideDhaka === undefined) {
      return res.status(400).json({ message: "All fields are required for direct checkout." });
    }
  
    try {
      const product = await productSchema.findById(productId);
      if (!product) {
        return res.status(404).json({ message: "Product not found." });
      }
  
      const itemSubtotal = product.price * quantity;
      const formattedItems = [
        {
          product: product._id,
          title: product.title,
          sku: sku || product.sku || `SKU-${product._id}`,
          quantity,
          subtotal: itemSubtotal,
        },
      ];
  
      const result = await processOrder({
        user: req.user,
        items: formattedItems,
        shippingAddress,
        insideDhaka,
        paymentType,
      });
  
      return res.status(200).json(result);
    } catch (error) {
      console.error("Direct Checkout Error:", error);
      return res.status(500).json({ message: "Server error during direct checkout." });
    }
  };

const getMyOrders = async (req, res) => {
    try {
        // Find all orders belonging to the logged-in user
        // .sort({ createdAt: -1 }) ensures the newest orders are at the top
        const orders = await orderSchema
            .find({ user: req.user._id })
            .populate('items.product', 'title thumbnail price slug') // Fetches basic product details
            .sort({ createdAt: -1 });

        return res.status(200).send({ 
            message: "Orders fetched successfully", 
            data: orders 
        });

    } catch (error) {
        console.log("Error fetching orders:", error);
        res.status(500).send({ message: "Internal Server Error" });
    }
};

module.exports = {cartCheckout,directCheckout, getMyOrders}  