// src/services/wallet.service.js
// Lõi Ví điểm + Đơn hàng gắn với model của backend này (file y hệt ở cả 2 backend).
const createWalletCore = require('./walletCore');
const WalletEntry = require('../models/walletEntry.model');
const Order = require('../models/order.model');
const Invitation = require('../models/invitation.model');
const InvitationTemplate = require('../models/invitationTemplate.model');
const Product = require('../models/product.model');
const Ambassador = require('../models/ambassador.model');
const AmbassadorLedger = require('../models/ambassadorLedger.model');
const Referral = require('../models/referral.model');
const Partner = require('../models/partner.model');
const PartnerLedger = require('../models/partnerLedger.model');
const ambassador = require('./ambassador.service');

module.exports = createWalletCore({
    WalletEntry, Order, Invitation, InvitationTemplate, Product, Ambassador, AmbassadorLedger, Referral, Partner, PartnerLedger, ambassador,
});
