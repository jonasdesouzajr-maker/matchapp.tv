/* Sync only approved activity categories. The detailed log stays on the device. */
(function () {
    'use strict';

    const labels = {
        match: 'Matched a title',
        ai: 'Used Ask AI',
        save: 'Saved a title',
        remove: 'Removed a title',
        seen: 'Marked a title as seen',
        share: 'Shared a Match',
        purchase: 'Completed a purchase action',
        platform: 'Opened a viewing service',
        together: 'Used Match Together',
        settings: 'Changed a setting'
    };

    async function record(type, label, data = {}) {
        const client = window.supabaseClient;
        if (!client?.auth?.getSession) return;

        try {
            // Guest activity belongs only to this device. Authorization still lives in Postgres.
            const { data: auth, error: authError } = await client.auth.getSession();
            if (authError || !auth?.session?.user?.id || client !== window.supabaseClient) return;

            const { error } = await client.rpc('record_user_activity', {
                p_type: type,
                p_label: label || null,
                p_data: data
            });
            if (!error) document.dispatchEvent(new CustomEvent('matchapp:historychange'));
        } catch {
            // An unavailable history service must never interrupt local actions.
        }
    }

    function mirror(type, meta) {
        if (!Object.hasOwn(labels, type)) return;
        const data = {};
        if (type === 'match' && meta?.platform) data.platform = String(meta.platform).slice(0, 60);
        return record(type, labels[type], data);
    }

    window.MatchActivityCloud = { record, mirror };
})();
