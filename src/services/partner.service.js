// src/services/partner.service.js
// Lõi "Bán hàng cùng iCards" + "Designer iCards" gắn với model của backend này (file y hệt ở cả 2 backend).
const createPartnerCore = require('./partnerCore');
const Partner = require('../models/partner.model');
const Lead = require('../models/partnerLead.model');
const Brief = require('../models/designBrief.model');
const PartnerLedger = require('../models/partnerLedger.model');
const Product = require('../models/product.model');
const InvitationTemplate = require('../models/invitationTemplate.model');
const Invitation = require('../models/invitation.model');
const User = require('../models/user.model');
const ambassador = require('./ambassador.service');

module.exports = createPartnerCore({
    Partner, Lead, Brief, PartnerLedger, Product, InvitationTemplate, Invitation, User, fingerprintOf: ambassador.fingerprintOf,
});
