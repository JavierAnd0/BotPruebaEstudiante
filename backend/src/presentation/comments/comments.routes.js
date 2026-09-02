'use strict';

const router = require('express').Router();
const { authFor }     = require('../middlewares/authMiddlewares');
const commentsAuth = authFor('comments');
const { roles }    = require('../middlewares/roles.middleware');
const { validate } = require('../middlewares/validate.middleware');
const { z }        = require('zod');
const ctrl         = require('./comments.controller');

const GenerateSchema = z.object({
  classroomId: z.string().uuid(),
  periodId:    z.string().uuid(),
});

const UpdateCommentSchema = z.object({
  finalComment: z.string().min(1).max(1000),
  status:       z.enum(['approved', 'rejected']),
});

router.post('/generate',     ...commentsAuth, roles('coordinator', 'school_admin'), validate(GenerateSchema), ctrl.generateComments);
router.get('/',              ...commentsAuth, roles('teacher', 'coordinator', 'school_admin'), ctrl.getComments);
router.put('/:id',           ...commentsAuth, roles('teacher', 'coordinator', 'school_admin'), validate(UpdateCommentSchema), ctrl.updateComment);
router.post('/approve-all',  ...commentsAuth, roles('coordinator', 'school_admin'), validate(GenerateSchema), ctrl.approveAll);

module.exports = router;
