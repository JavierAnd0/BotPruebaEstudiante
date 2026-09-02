'use strict';

const router = require('express').Router();
const { authFor }  = require('../middlewares/authMiddlewares');
const deliveryAuth = authFor('delivery');
const { roles } = require('../middlewares/roles.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { z }     = require('zod');
const ctrl      = require('./delivery.controller');

const SendSchema = z.object({
  classroomId: z.string().uuid(),
  periodId:    z.string().uuid(),
  channel:     z.enum(['email', 'whatsapp']).default('email'),
});

router.post('/send',  ...deliveryAuth, roles('coordinator', 'school_admin'), validate(SendSchema), ctrl.sendReportCards);
router.get('/status', ...deliveryAuth, roles('coordinator', 'school_admin'), ctrl.getDeliveryStatus);

module.exports = router;
