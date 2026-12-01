const { spawnSync } = require('node:child_process');

const action = process.argv[2];
const actions = {
  build: ['eas-cli@latest', 'build', '--platform', 'android', '--profile', 'production'],
  submit: ['eas-cli@latest', 'submit', '--platform', 'android', '--profile', 'production'],
};

if (!actions[action]) {
  console.error('Use "build" ou "submit" como ação da Play Store.');
  process.exit(1);
}

if (process.env.NOREA_ENABLE_PLAY_STORE !== '1') {
  console.error(
    'Play Store reservada: nenhuma build ou submissão foi iniciada. ' +
      'Após registrar e verificar a conta, use NOREA_ENABLE_PLAY_STORE=1 para confirmar a ação.',
  );
  process.exit(1);
}

const result = spawnSync('npx', actions[action], { stdio: 'inherit' });
process.exit(typeof result.status === 'number' ? result.status : 1);
