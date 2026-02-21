/**
 * routes/availabilityRoutes.js — Mounted at /api/availability
 *
 * All routes require a valid JWT — authenticate is applied at router level
 * so every handler below is protected automatically.
 *
 * Route map
 * ─────────
 *   GET    /my     Return the authenticated host's availability slots
 *   POST   /       Create a new slot (runs validateAvailability first)
 *   DELETE /:id    Soft-delete a slot the user owns
 *
 * Middleware order on POST:
 *   authenticate → validateAvailability → create
 *
 *   authenticate          verifies JWT, populates req.user
 *   validateAvailability  Joi schema (format + past date + min duration),
 *                         populates req.validatedBody; responds 422 on error
 *   create                calls service (overlap check + DB insert)
 */

const { Router }             = require('express');
const { authenticate }       = require('../middleware/auth');
const validateAvailability   = require('../middleware/validateAvailability');
const availabilityController = require('../controllers/availabilityController');

const router = Router();

// JWT guard on every route in this file
router.use(authenticate);

router.get('/my',     availabilityController.list);
router.post('/',      validateAvailability, availabilityController.create);
router.delete('/:id', availabilityController.remove);

module.exports = router;
