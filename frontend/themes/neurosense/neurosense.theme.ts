// The neurosense theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in neurosense.settings.json and the generated neurosense.settings.ts;
// change them with `astryx experimental theme editor set neurosense ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {neurosenseSettings} from './neurosense.settings';

export const neurosenseTheme = defineTheme({
  extends: neurosenseSettings,
  name: 'neurosense',
});
