import { eq, inArray } from 'drizzle-orm';

import { db } from '../db';
import type { ApiKeyWithSecrets, ProjectInsertModel, ProjectModel } from '../schema';
import { apiKeyTable, llmModelApiKeyMappingTable, projectTable } from '../schema';

export async function dbGetAllProjects() {
  return await db.select().from(projectTable).orderBy(projectTable.name);
}

export async function dbGetProjectById(projectId: string) {
  return (await db.select().from(projectTable).where(eq(projectTable.id, projectId)))[0];
}

export async function dbGetProjectsWithApiKeys() {
  const rows = await db
    .select()
    .from(projectTable)
    .innerJoin(apiKeyTable, eq(apiKeyTable.projectId, projectTable.id))
    .orderBy(projectTable.createdAt, apiKeyTable.createdAt);

  return organizeProjectsWithApiKeys(rows);
}

function organizeProjectsWithApiKeys(
  rows: {
    project: ProjectModel;
    api_key: ApiKeyWithSecrets;
  }[],
) {
  const projectMap = new Map<
    string,
    {
      project: ProjectModel;
      apiKeys: ApiKeyWithSecrets[];
    }
  >();

  for (const row of rows) {
    const projectId = row.project.id;

    if (!projectMap.has(projectId)) {
      projectMap.set(projectId, {
        project: row.project,
        apiKeys: [],
      });
    }

    projectMap.get(projectId)?.apiKeys.push(row.api_key);
  }

  return Array.from(projectMap.values());
}

export async function dbCreateProject(project: ProjectInsertModel) {
  const projectCreated = await db
    .insert(projectTable)
    .values({ ...project })
    .returning();
  return projectCreated[0];
}

export async function dbUpdateProject(project: Omit<ProjectModel, 'createdAt'>) {
  const projectUpdated = await db
    .update(projectTable)
    .set({ name: project.name })
    .where(eq(projectTable.id, project.id))
    .returning();
  return projectUpdated[0];
}

export async function dbDeleteProject(projectId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projectTable.id })
      .from(projectTable)
      .where(eq(projectTable.id, projectId))
      .limit(1);
    if (!project) return false;

    const apiKeys = await tx
      .select({ id: apiKeyTable.id })
      .from(apiKeyTable)
      .where(eq(apiKeyTable.projectId, projectId));
    const apiKeyIds = apiKeys.map((apiKey) => apiKey.id);

    if (apiKeyIds.length > 0) {
      await tx
        .delete(llmModelApiKeyMappingTable)
        .where(inArray(llmModelApiKeyMappingTable.apiKeyId, apiKeyIds));
      await tx.delete(apiKeyTable).where(inArray(apiKeyTable.id, apiKeyIds));
    }

    await tx.delete(projectTable).where(eq(projectTable.id, projectId));
    return true;
  });
}
