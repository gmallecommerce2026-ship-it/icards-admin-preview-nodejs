// src/services/activation.service.js — mã kích hoạt gói đối tác gắn với model của backend này (file y hệt ở cả 2 backend).
const createActivationCore = require('./activationCore');
const ActivationCode = require('../models/activationCode.model');
const Partner = require('../models/partner.model');
const Invitation = require('../models/invitation.model');
const Order = require('../models/order.model');

module.exports = createActivationCore({ ActivationCode, Partner, Invitation, Order });
