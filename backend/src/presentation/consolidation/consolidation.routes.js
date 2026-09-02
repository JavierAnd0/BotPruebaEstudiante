'use strict';

const router = require('express').Router();
const { authFor }     = require('../middlewares/authMiddlewares');
const consolidationAuth = authFor('consolidation');
const { roles }    = require('../middlewares/roles.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { z }        = require('zod');
const ctrl         = require('./consolidation.controller');

const RunConsolidationSchema = z.object({
  classroomId: z.string().uuid(),
  periodId:    z.string().uuid(),
});

router.post('/', ...consolidationAuth, roles('coordinator', 'school_admin'), validate(RunConsolidationSchema), ctrl.runConsolidation);
router.get('/',  ...consolidationAuth, roles('teacher', 'coordinator', 'school_admin'), ctrl.getSummary);

module.exports = router;
