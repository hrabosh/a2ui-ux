import {mountData} from './explorer.js';

// Use the host application's Stimulus instance, including when served as native ES modules.
export function registerDashboard(application, Controller) {
    application.register('a2ui-dashboard', class extends Controller {
        connect() {
            if (this.mounted) return;
            this.mounted = true;
            mountData(this.element);
        }
    });
}
