const express = require('express');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.get('/', (req, res) => {
  return sendSuccess(res, {
    status: 'ok',
    service: 'paytm-saathi-api',
    version: '1.0.0',
  });
});

module.exports = router;
