const { randomInt } = require('node:crypto');

function drawRecipients(participants, random = randomInt) {
  if (participants.length < 3) {
    throw new Error('Adicione pelo menos 3 pessoas para realizar o sorteio.');
  }

  // Shuffling until no one draws themselves samples valid permutations uniformly.
  let recipients;
  do {
    recipients = [...participants];
    for (let i = recipients.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
    }
  } while (recipients.some((recipient, i) => recipient.id === participants[i].id));

  return recipients;
}

module.exports = { drawRecipients };
