const express = require('express');
const axios = require('axios');

module.exports = function registerSatisfactoryRoutes({ config, verifySession }) {
  const router = express.Router();

  const updateSatisfactory = async (req, res) => {
    const { session_id, email } = req.body || {};
    if (!session_id || !email) {
      return res.status(401).json({ error: 'A valid user session is required' });
    }

    let session;
    try {
      session = await verifySession(session_id, email);
    } catch (error) {
      console.error('Satisfactory update session validation failed:', error.message);
      return res.status(500).json({ error: 'Could not validate the user session' });
    }
    if (!session || !session.success) {
      return res.status(401).json({ error: 'Invalid or expired user session' });
    }

    if (!config.servers.dowGamingApiToken) {
      return res.status(503).json({ error: 'Gaming server API token is not configured' });
    }

    const url = `http://${config.servers.dowGaming}/api/update-satisfactory`;
    try {
      const upstream = await axios.post(url, {}, {
        timeout: 30000,
        headers: {
          Authorization: `Bearer ${config.servers.dowGamingApiToken}`
        },
        validateStatus: () => true
      });

      return res.status(upstream.status).send(upstream.data);
    } catch (error) {
      console.error('Satisfactory update request failed:', error.message);
      return res.status(502).json({ error: 'Could not reach the gaming server update API' });
    }
  };

  router.post('/api/update_satisfactory', updateSatisfactory);
  router.post('/update_satisfactory', updateSatisfactory);

  return router;
};
