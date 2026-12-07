import { configRead, configWrite, configGetDesc, configAddChangeListener } from '../../core/config.js';
import { createElement } from '../dom.js';
import { createConfigCheckbox, createSection } from './controls/index.js';
import { createControlRow, createCycleControl } from './controls/cycle-row.js';
import { showNotification } from '../toast/index.js';
import { openPairingDialog } from '../../voice-over-translation/pairing-dialog.ts';
import { votPairingClient } from '../../voice-over-translation/pairing-client.ts';
let yandexPairingLabel = 'Open QR pairing';
const yandexPairingDisplayUpdaters = new Set();
function createVoiceOverVolumeControl(key) {
  const step = 5;
  const clampVolume = (value) => Math.min(100, Math.max(0, Number(value) || 0));
  const displayValue = () => `${clampVolume(configRead(key))}%`;
  const changeValue = (delta) => {
    configWrite(key, clampVolume(Number(configRead(key)) + delta));
    updateDisplay();
  };
  const { container, updateDisplay } = createControlRow(
    configGetDesc(key),
    displayValue,
    () => changeValue(-step),
    () => changeValue(step)
  );

  configAddChangeListener(key, updateDisplay);
  updateDisplay();
  return container;
}

function updateYandexPairingLabel(status) {
  yandexPairingLabel = status?.valid
    ? status.accountLabel
      ? `Connected · ${status.accountLabel}`
      : 'Connected'
    : 'Open QR pairing';
  yandexPairingDisplayUpdaters.forEach((update) => {
    update();
  });
}

async function openYandexPairing() {
  const status = await openPairingDialog();
  updateYandexPairingLabel(status);
  if (status.valid) {
    configWrite('enableVoiceOverTranslationLivelyVoice', true);
    showNotification('Yandex Lively Voices Connected');
  }
  return status;
}

function createYandexPairingControl() {
  const activate = () => {
    void openYandexPairing();
  };
  const { container, updateDisplay } = createControlRow(
    'Yandex account',
    () => yandexPairingLabel,
    activate,
    activate
  );
  yandexPairingDisplayUpdaters.add(updateDisplay);
  updateDisplay();
  void votPairingClient
    .status()
    .then(updateYandexPairingLabel)
    .catch(() => updateYandexPairingLabel(null));
  return container;
}

window.addEventListener('ytaf-vot-pairing-required', () => {
  void openYandexPairing();
});

const voiceOverTranslationModes = {
  foreign: 'Different-language videos',
  always: 'Every video'
};

const voiceOverTranslationSourceLanguages = {
  auto: 'Auto-detect',
  en: 'English',
  ru: 'Russian',
  zh: 'Chinese',
  ko: 'Korean',
  ar: 'Arabic',
  fr: 'French',
  it: 'Italian',
  es: 'Spanish',
  de: 'German',
  lt: 'Lithuanian',
  lv: 'Latvian',
  ja: 'Japanese'
};

const voiceOverTranslationTargetLanguages = {
  ru: 'Russian',
  en: 'English',
  kk: 'Kazakh'
};

export function buildTranslationPage() {
  const pageTranslation = createElement('div', {
    class: 'ytaf-settings-page',
    id: 'ytaf-page-translation',
    style: { display: 'none' }
  });
  pageTranslation.appendChild(
    createSection('Voice-over Translation', [
      createConfigCheckbox('enableVoiceOverTranslation'),
      createConfigCheckbox('enableVoiceOverTranslationNotifications'),
      createConfigCheckbox('voiceOverTranslationForceOriginalAudio'),
      createConfigCheckbox('enableVoiceOverTranslationLivelyVoice'),
      createYandexPairingControl(),
      createElement('div', {
        text: 'Lively voices currently support English to Russian translation.',
        style: { color: '#aaa', fontSize: '18px', padding: '4px 12px 12px' }
      }),
      createCycleControl(
        'voiceOverTranslationMode',
        'Automatic translation',
        Object.keys(voiceOverTranslationModes),
        voiceOverTranslationModes
      ),
      createCycleControl(
        'voiceOverTranslationSourceLanguage',
        'Video language',
        Object.keys(voiceOverTranslationSourceLanguages),
        voiceOverTranslationSourceLanguages
      ),
      createCycleControl(
        'voiceOverTranslationTargetLanguage',
        'Translate to',
        Object.keys(voiceOverTranslationTargetLanguages),
        voiceOverTranslationTargetLanguages
      ),
      createVoiceOverVolumeControl('voiceOverTranslationOriginalVolume'),
      createVoiceOverVolumeControl('voiceOverTranslationVolume')
    ])
  );
  return pageTranslation;
}
