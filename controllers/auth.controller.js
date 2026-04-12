const { login } = require("../services/auth.service");

function postLogin(req, res) {
  const { username, password } = req.body || {};
  const result = login(username, password);

  if (result.authenticated) {
    return res.json({ authenticated: true });
  }

  return res.status(401).json({
    authenticated: false,
    message: result.message,
  });
}

module.exports = {
  postLogin,
};
