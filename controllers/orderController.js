const cartSchema = require("../models/cartSchema");
const orderSchema = require("../models/orderSchema");
const stripe = require('stripe')(process.env.STRIVE_SEC);

const checkout = async (req, res)=> {
    const {paymentType, cartId, shippingAddress, insideDhaka } = req.body;
    
    try {
        if(!paymentType || !cartId || !shippingAddress || !insideDhaka) {
            return res.status(400).send({message: "All Fields Are Required"});
        }
            
        const cartData = await cartSchema.findOne({_id: cartId}).populate('items.product');
        if(!cartData) return res.status(400).send({message: "Invalid Request"});
            
        const orderNumber = `${Date.now()}`;
        const charge = insideDhaka === "true" ? 80 : 120;

        const totalPrice = cartData.items.reduce((total, current)=> { 
            return total + current.subtotal;
        }, charge);
       
        const orderData = new orderSchema({
            user: req.user._id, 
            items: cartData.items,
            shippingAddress,
            insideDhaka, 
            deliveryCharge: charge,
            totalPrice,
            payment:{
                method: paymentType
            },
            orderNumber,
        });

        await orderData.save();

        if(paymentType === "cash") {
            // Optional: Clear the cart here if needed
            return res.status(200).send({message: "Order Placed Successfully", url: "/success"}); // adjust success URL as needed
        }

        // Map cart items dynamically for Stripe
        const stripeLineItems = cartData.items.map((item) => ({
            price_data: {
                currency: 'BDT',
                product_data: {
                    name: item.product.title || 'Product',
                },
                unit_amount: Math.round((item.subtotal / item.quantity) * 100), // Stripe expects cents/paisa
            },
            quantity: item.quantity,
        }));

        // Add Delivery Charge as a line item
        stripeLineItems.push({
            price_data: {
                currency: 'BDT',
                product_data: { name: 'Delivery Charge' },
                unit_amount: charge * 100,
            },
            quantity: 1,
        });

        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            line_items: stripeLineItems,
            customer_email: `${req.user.email}`,
            success_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/success`, // Update these to your frontend routes
            cancel_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/cart`,
        });

        // ⚠️ NEW: Send the URL as JSON instead of res.redirect
        res.status(200).json({ url: session.url });

    } catch (error) {
        console.log(error);
        res.status(500).send({message: "Internal Server Error"});
    }
}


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

module.exports = {checkout, getMyOrders}  