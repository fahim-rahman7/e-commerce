const orderSchema = require("../models/orderSchema");
const Stripe = require("stripe");

const processOrder = async ({ user, items, shippingAddress, phone, insideDhaka, paymentType }) => {
  const isDhaka = String(insideDhaka) === "true";
  const deliveryCharge = isDhaka ? 80 : 120;

  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const totalPrice = subtotal + deliveryCharge;
  const orderNumber = `${Date.now()}`;

  const order = new orderSchema({
    user: user._id, 
    items,
    shippingAddress,
    phone, // Added phone field here
    insideDhaka: isDhaka,
    deliveryCharge,
    totalPrice,
    payment: { method: paymentType },
    orderNumber,
  });

  await order.save();

  if (paymentType === "cash") {
    return { url: "/success", orderId: order._id };
  }

  // 1. Check Key and Instantiate Stripe dynamically inside function
  const stripeKey = process.env.STRIPE_SEC || process.env.STRIVE_SEC || process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error("Stripe API Secret Key is missing from process.env");
  }
  const stripe = new Stripe(stripeKey);

  // 2. Build Stripe Line Items
  const lineItems = items.map((item) => ({
    price_data: {
      currency: "bdt",
      product_data: { name: item.title || "Product" },
      unit_amount: Math.round((item.subtotal / item.quantity) * 100),
    },
    quantity: item.quantity,
  }));

  lineItems.push({
    price_data: {
      currency: "bdt",
      product_data: { name: "Delivery Charge" },
      unit_amount: deliveryCharge * 100,
    },
    quantity: 1,
  });

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    customer_email: user.email,
    success_url: `${process.env.FRONTEND_URL || "http://localhost:5173"}/success`,
    cancel_url: `${process.env.FRONTEND_URL || "http://localhost:5173"}/cart`,
  });

  return { url: session.url, orderId: order._id };
};

module.exports = { processOrder };