// src/services/ambassador.service.js
// Lõi chương trình Đại sứ (bản sao y hệt ở backend công khai) gắn với model của backend admin.
const createCore = require('./ambassadorCore');
const Ambassador = require('../models/ambassador.model');
const Referral = require('../models/referral.model');
const Ledger = require('../models/ambassadorLedger.model');
const Invitation = require('../models/invitation.model');
const User = require('../models/user.model');

module.exports = createCore({ Ambassador, Referral, Ledger, Invitation, User });
