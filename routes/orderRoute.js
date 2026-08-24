const { getMyOrders, directCheckout, cartCheckout } = require("../controllers/orderController");
const route = require("express").Router();



route.get("/myorders", getMyOrders);
route.post("/checkout/direct", directCheckout);
route.post("/checkout/cart", cartCheckout);

module.exports = route;