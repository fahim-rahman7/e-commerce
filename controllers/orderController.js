const cartSchema = require("../models/cartSchema");
const orderSchema = require("../models/orderSchema");
const stripe = require('stripe')(process.env.STRIVE_SEC);


const checkout = async (req, res)=> {
    const {paymentType, cartId, shippingAddress, insideDhaka } = req.body;
    try {
        if(!paymentType || !cartId || !shippingAddress || !insideDhaka) return res.status(400).send({message: "All Fields Are Required"});
            const cartData = await cartSchema.findOne({_id: cartId});
        console.log(cartData);
        if(!cartData) return res.status(400).send({message: "Invalid Request"})
            const orderNumber = `${Date.now()}`
            const charge = insideDhaka === "true" ? 80 : 120;

        const totalPrice = cartData.items.reduce((total, current)=> {
            return total += current.subtotal
        },charge)
       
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
            return res.status(200).send({message: "Order Placed Successfully"})
        }

        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            line_items: [
                {
                    price_data: {
                        currency: 'BDT',
                        product_data: {
                            name: 'T-Shirt',
                            description: `Blue T-Shirt with chest print`,
                        },
                        unit_amount: totalPrice * 100,
                    },
                    quantity: 1,
                }
            ],
            customer_email: `${req.user.email}`,
            success_url: `https://example.com/success`,
            cancel_url: `https://example.com/error`,
        });
        console.log(session);

        res.redirect(303, session.url);

    } catch (error) {
        console.log(error);
        res.status(500).send({message: "Internal Server Error"})
    }
}

module.exports = {checkout}