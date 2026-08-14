const { checkout, getMyOrders } = require("../controllers/orderController");
const route = require("express").Router();



route.get("/myorders", getMyOrders);
route.post("/checkout", checkout);

module.exports = route;