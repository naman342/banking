const VALID_USERNAME = "naman";
const VALID_PASSWORD = "N@man1234";

function login(username, password) {
  if (username === VALID_USERNAME && password === VALID_PASSWORD) {
    return { authenticated: true };
  }
  return { authenticated: false, message: "authentication failed" };
}

module.exports = {
  login,
};
