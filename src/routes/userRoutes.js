const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate } = require('../middlewares/authMiddleware');
const { tenantMiddleware } = require('../middlewares/tenantMiddleware');

const { checkPermission } = require('../middlewares/permissionMiddleware');

router.use(authenticate);
router.use(tenantMiddleware);

router.get('/', checkPermission('users', 'users', 'view'), userController.listUsers);
router.post('/', checkPermission('users', 'users', 'create'), userController.createUser);
router.put('/change-password', userController.changePassword);
router.put('/:id', checkPermission('users', 'users', 'edit'), userController.updateUser);
router.put('/:id/status', checkPermission('users', 'users', 'edit'), userController.changeUserStatus);

module.exports = router;
