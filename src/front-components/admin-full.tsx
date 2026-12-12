import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { t, useSelectedObjectMetadata, useUserId } from 'twenty-sdk/front-component';
import { IDS } from '../constants/ids.ts';
import { canManageApplications } from '../lib/admin-navigation.ts';
import { FaqManagerEntry } from '../ui/faq-manager-page.tsx';
import { WorkspaceAppearanceBoundary } from '../ui/workspace-appearance-context.tsx';
import { AdminFrame, AdminWorkspace } from './admin-center.tsx';

function AdminFull() {
  // Keep the same appearance while the permissions notice gives way to the page.
  return <WorkspaceAppearanceBoundary><AdminContent /></WorkspaceAppearanceBoundary>;
}

function AdminContent() {
  const userId = useUserId();
  const selectedObject = useSelectedObjectMetadata();
  const [attempt, setAttempt] = useState(0);
  const [check, setCheck] = useState<{ userId: string; status: 'allowed' | 'denied' | 'failed' }>();
  const status = !userId ? 'denied' : check?.userId === userId ? check.status : 'loading';

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void canManageApplications()
      .then(allowed => {
        if (active) setCheck({ userId, status: allowed ? 'allowed' : 'denied' });
      })
      .catch(() => {
        if (active) setCheck({ userId, status: 'failed' });
      });
    return () => { active = false; };
  }, [userId, attempt]);

  if (status === 'allowed') {
    return selectedObject?.nameSingular === 'supportFaq' ? <FaqManagerEntry /> : <AdminWorkspace />;
  }

  return (
    <AdminFrame>
      <section className="omni-admin__notice">
        {status === 'loading' && <p role="status">{t('Checking administration permissions…')}</p>}
        {status === 'denied' && <p>{t('This page requires the Twenty “Workspace Apps” permission.')}</p>}
        {status === 'failed' && <>
          <p role="alert">{t('Could not check the administration permission.')}</p>
          <button className="omni-admin__button" type="button" onClick={() => {
            setCheck(undefined);
            setAttempt(attempt + 1);
          }}>{t('Retry')}</button>
        </>}
      </section>
    </AdminFrame>
  );
}

export default defineFrontComponent({
  universalIdentifier: IDS.FRONT_ADMIN_FULL,
  name: 'omnichannel-admin-full',
  description: 'Full-page Omnichannel administration.',
  component: AdminFull,
});
