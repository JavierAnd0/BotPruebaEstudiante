'use strict';

const { DeliveryKnexRepository }    = require('../../infrastructure/database/knex/DeliveryKnexRepository');
const { createEmailAdapter }        = require('../../infrastructure/email/emailAdapter');
const { SendReportCardsUseCase }    = require('../../application/delivery/SendReportCardsUseCase');
const { GetDeliveryStatusUseCase }  = require('../../application/delivery/GetDeliveryStatusUseCase');
const authConfig                    = require('../../config/auth');

const deliveryRepo      = new DeliveryKnexRepository();
const emailAdapter      = createEmailAdapter();
const sendUseCase       = new SendReportCardsUseCase(deliveryRepo, emailAdapter, { mailFrom: authConfig.mailFrom });
const statusUseCase     = new GetDeliveryStatusUseCase(deliveryRepo);

/**
 * POST /api/v1/delivery/send
 * Body: { classroomId, periodId, channel: 'email' }
 */
async function sendReportCards(req, res, next) {
  try {
    const { classroomId, periodId, channel = 'email' } = req.body;

    if (channel !== 'email') {
      return res.status(501).json({
        error: `El canal "${channel}" no está disponible actualmente. Solo se admite "email".`,
        code:  'CHANNEL_NOT_IMPLEMENTED',
      });
    }

    const result = await sendUseCase.execute({ schoolId: req.schoolId, classroomId, periodId, channel });
    res.json(result);
  } catch (err) { next(err); }
}

/**
 * GET /api/v1/delivery/status?classroomId=&periodId=
 */
async function getDeliveryStatus(req, res, next) {
  try {
    const { classroomId, periodId } = req.query;
    const status = await statusUseCase.execute({ schoolId: req.schoolId, classroomId, periodId });
    res.json({ data: status });
  } catch (err) { next(err); }
}

module.exports = { sendReportCards, getDeliveryStatus };
