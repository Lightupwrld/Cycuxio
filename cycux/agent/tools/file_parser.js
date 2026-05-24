const fs = require('fs');
module.exports.parseFile = function parseFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return '';
    const content = fs.readFileSync(filePath, 'utf8');
    return content.slice(0, 2000);
  } catch (e) {
    return '';
  }
};
