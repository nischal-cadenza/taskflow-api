import { Injectable, inject, signal } from '@angular/core';

import { Api } from '../../platform/api/generated/api';
import { apiV1ProjectsGet } from '../../platform/api/generated/fn/projects/api-v-1-projects-get';
import type { ProjectDto } from '../../platform/api/generated/models/project-dto';
import { toUiProblem } from '../../platform/http/problem';
import {
  pagedError,
  pagedIdle,
  pagedLoaded,
  pagedLoading,
  type PagedState,
} from '../../platform/state/async-state';

@Injectable({ providedIn: 'root' })
export class ProjectsState {
  private readonly api = inject(Api);
  private readonly stateSig = signal<PagedState<ProjectDto>>(pagedIdle());

  readonly state = this.stateSig.asReadonly();

  async load(page = 1): Promise<void> {
    this.stateSig.update((current) => pagedLoading(current));
    try {
      const result = await this.api.invoke(apiV1ProjectsGet, { page, pageSize: 50 });
      this.stateSig.update((current) => pagedLoaded(current, result));
    } catch (error) {
      this.stateSig.update((current) => pagedError(current, toUiProblem(error)));
    }
  }
}
