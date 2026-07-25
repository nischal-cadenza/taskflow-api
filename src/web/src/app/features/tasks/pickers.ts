import { Api } from '../../platform/api/generated/api';
import { apiV1ProjectsProjectIdLabelsGet } from '../../platform/api/generated/fn/labels/api-v-1-projects-project-id-labels-get';
import { apiV1ProjectsProjectIdMembersGet } from '../../platform/api/generated/fn/projects/api-v-1-projects-project-id-members-get';
import type { LabelDto } from '../../platform/api/generated/models/label-dto';
import type { UserSummaryDto } from '../../platform/api/generated/models/user-summary-dto';

const PICKER_PAGE_SIZE = 100;

/**
 * The assignee/label option lists shared by the filter bar and the task form.
 * Failures degrade to empty pickers on purpose — the other dimensions keep
 * working and the platform still validates every write (US5).
 */
export async function loadProjectPickers(
  api: Api,
  projectId: string,
): Promise<{ members: UserSummaryDto[]; labels: LabelDto[] }> {
  try {
    const [membersPage, labelsPage] = await Promise.all([
      api.invoke(apiV1ProjectsProjectIdMembersGet, {
        projectId,
        page: 1,
        pageSize: PICKER_PAGE_SIZE,
      }),
      api.invoke(apiV1ProjectsProjectIdLabelsGet, {
        projectId,
        page: 1,
        pageSize: PICKER_PAGE_SIZE,
      }),
    ]);
    return {
      members: (membersPage.items ?? []).map((member) => member.user),
      labels: labelsPage.items ?? [],
    };
  } catch {
    return { members: [], labels: [] };
  }
}
