// src/services/designerStudio.service.js — Designer iCards giai đoạn 1 gắn với model của backend này (file y hệt ở cả 2 backend).
const createDesignerStudio = require('./designerStudio');
const Partner = require('../models/partner.model');
const Brief = require('../models/designBrief.model');
const PartnerLedger = require('../models/partnerLedger.model');
const InvitationTemplate = require('../models/invitationTemplate.model');
const Invitation = require('../models/invitation.model');
const TemplateSubmission = require('../models/templateSubmission.model');

module.exports = createDesignerStudio({ Partner, Brief, PartnerLedger, InvitationTemplate, Invitation, TemplateSubmission });
