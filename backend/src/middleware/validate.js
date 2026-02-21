/**
 * middleware/validate.js — Reusable Joi validation middleware factory.
 *
 * Usage:
 *   router.post('/foo', validate(myJoiSchema), controller.foo);
 *
 * This factory pattern is an alternative to inline validation inside
 * each controller — use whichever style keeps the controller cleaner.
 */

function validate(schema, target = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[target], { abortEarly: false });

    if (error) {
      return res.status(422).json({
        success: false,
        errors: error.details.map((d) => d.message),
      });
    }

    req[target] = value; // replace raw input with sanitised/coerced values
    next();
  };
}

module.exports = validate;
