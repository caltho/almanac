-- Every rule that asked "does this person hold a share of this kind?" now also asks "from the owner of this row?"
-- Written out from the 46 policies that called the older check. Shares that already exist go on working for the rows of whoever gave them.
begin;

-- The check from the savings migration, with one more line: a share that is narrowed by a scope opens nothing here, as before.
create or replace function almanac.can_access_from(
	p_owner_id uuid,
	p_resource_type text,
	p_resource_id uuid,
	p_perm almanac.share_perm default 'read'
) returns boolean
language sql
stable
security invoker
set search_path = almanac, public
as $$
	select exists (
		select 1
		from almanac.shares s
		where s.owner_id = p_owner_id
			and s.grantee_id = auth.uid()
			and s.resource_type = p_resource_type
			and s.perms && array[p_perm]::almanac.share_perm[]
			and (s.resource_id is null or s.resource_id = p_resource_id)
			and s.scope = '{}'::jsonb
	);
$$;

alter policy "activities_select" on almanac.activities
	using (((archived_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'activities', id, 'read'))));

alter policy "activities_update" on almanac.activities
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'activities', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'activities', id, 'write')));

alter policy "activity_logs_delete" on almanac.activity_logs
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.activities a
  WHERE ((a.id = activity_logs.activity_id) AND almanac.can_access_from(a.owner_id, 'activities', a.id, 'write'))))));

alter policy "activity_logs_insert" on almanac.activity_logs
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.activities a
  WHERE ((a.id = activity_logs.activity_id) AND ((a.owner_id = auth.uid()) OR almanac.can_access_from(a.owner_id, 'activities', a.id, 'write')))))));

alter policy "activity_logs_select" on almanac.activity_logs
	using ((EXISTS ( SELECT 1
   FROM almanac.activities a
  WHERE ((a.id = activity_logs.activity_id) AND (a.archived_at IS NULL) AND ((a.owner_id = auth.uid()) OR almanac.can_access_from(a.owner_id, 'activities', a.id, 'read'))))));

alter policy "assets_select" on almanac.assets
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'assets', id, 'read')));

alter policy "assets_update" on almanac.assets
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'assets', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'assets', id, 'write')));

alter policy "categories_select" on almanac.categories
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'finance', id, 'read')));

alter policy "checklist_items_delete" on almanac.checklist_items
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.checklists c
  WHERE ((c.id = checklist_items.checklist_id) AND almanac.can_access_from(c.owner_id, 'checklists', c.id, 'write'))))));

alter policy "checklist_items_insert" on almanac.checklist_items
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.checklists c
  WHERE ((c.id = checklist_items.checklist_id) AND ((c.owner_id = auth.uid()) OR almanac.can_access_from(c.owner_id, 'checklists', c.id, 'write')))))));

alter policy "checklist_items_select" on almanac.checklist_items
	using ((EXISTS ( SELECT 1
   FROM almanac.checklists c
  WHERE ((c.id = checklist_items.checklist_id) AND (c.archived_at IS NULL) AND ((c.owner_id = auth.uid()) OR almanac.can_access_from(c.owner_id, 'checklists', c.id, 'read'))))));

alter policy "checklist_items_update" on almanac.checklist_items
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.checklists c
  WHERE ((c.id = checklist_items.checklist_id) AND almanac.can_access_from(c.owner_id, 'checklists', c.id, 'write'))))))
	with check (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.checklists c
  WHERE ((c.id = checklist_items.checklist_id) AND almanac.can_access_from(c.owner_id, 'checklists', c.id, 'write'))))));

alter policy "checklists_select" on almanac.checklists
	using (((archived_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'checklists', id, 'read'))));

alter policy "checklists_update" on almanac.checklists
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'checklists', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'checklists', id, 'write')));

alter policy "dataset_rows_delete" on almanac.dataset_rows
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.datasets d
  WHERE ((d.id = dataset_rows.dataset_id) AND almanac.can_access_from(d.owner_id, 'datasets', d.id, 'write'))))));

alter policy "dataset_rows_insert" on almanac.dataset_rows
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.datasets d
  WHERE ((d.id = dataset_rows.dataset_id) AND ((d.owner_id = auth.uid()) OR almanac.can_access_from(d.owner_id, 'datasets', d.id, 'write')))))));

alter policy "dataset_rows_select" on almanac.dataset_rows
	using ((EXISTS ( SELECT 1
   FROM almanac.datasets d
  WHERE ((d.id = dataset_rows.dataset_id) AND ((d.owner_id = auth.uid()) OR almanac.can_access_from(d.owner_id, 'datasets', d.id, 'read'))))));

alter policy "dataset_rows_update" on almanac.dataset_rows
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.datasets d
  WHERE ((d.id = dataset_rows.dataset_id) AND almanac.can_access_from(d.owner_id, 'datasets', d.id, 'write'))))))
	with check (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.datasets d
  WHERE ((d.id = dataset_rows.dataset_id) AND almanac.can_access_from(d.owner_id, 'datasets', d.id, 'write'))))));

alter policy "datasets_select" on almanac.datasets
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'datasets', id, 'read')));

alter policy "datasets_update" on almanac.datasets
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'datasets', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'datasets', id, 'write')));

alter policy "habit_checks_delete" on almanac.habit_checks
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.habits h
  WHERE ((h.id = habit_checks.habit_id) AND almanac.can_access_from(h.owner_id, 'habits', h.id, 'write'))))));

alter policy "habit_checks_insert_own" on almanac.habit_checks
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.habits h
  WHERE ((h.id = habit_checks.habit_id) AND ((h.owner_id = auth.uid()) OR almanac.can_access_from(h.owner_id, 'habits', h.id, 'write')))))));

alter policy "habit_checks_select" on almanac.habit_checks
	using ((EXISTS ( SELECT 1
   FROM almanac.habits h
  WHERE ((h.id = habit_checks.habit_id) AND ((h.owner_id = auth.uid()) OR almanac.can_access_from(h.owner_id, 'habits', h.id, 'read'))))));

alter policy "habits_select" on almanac.habits
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'habits', id, 'read')));

alter policy "habits_update" on almanac.habits
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'habits', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'habits', id, 'write')));

alter policy "journal_entries_select" on almanac.journal_entries
	using (((deleted_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'journal', id, 'read'))));

alter policy "journal_entries_update" on almanac.journal_entries
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'journal', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'journal', id, 'write')));

alter policy "project_blocks_delete" on almanac.project_blocks
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.projects p
  WHERE ((p.id = project_blocks.project_id) AND almanac.can_access_from(p.owner_id, 'projects', p.id, 'write'))))));

alter policy "project_blocks_insert" on almanac.project_blocks
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.projects p
  WHERE ((p.id = project_blocks.project_id) AND ((p.owner_id = auth.uid()) OR almanac.can_access_from(p.owner_id, 'projects', p.id, 'write')))))));

alter policy "project_blocks_select" on almanac.project_blocks
	using ((EXISTS ( SELECT 1
   FROM almanac.projects p
  WHERE ((p.id = project_blocks.project_id) AND ((p.owner_id = auth.uid()) OR almanac.can_access_from(p.owner_id, 'projects', p.id, 'read'))))));

alter policy "project_blocks_update" on almanac.project_blocks
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.projects p
  WHERE ((p.id = project_blocks.project_id) AND almanac.can_access_from(p.owner_id, 'projects', p.id, 'write'))))))
	with check (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.projects p
  WHERE ((p.id = project_blocks.project_id) AND almanac.can_access_from(p.owner_id, 'projects', p.id, 'write'))))));

alter policy "projects_select" on almanac.projects
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'projects', id, 'read')));

alter policy "projects_update" on almanac.projects
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'projects', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'projects', id, 'write')));

alter policy "recipe_versions_delete" on almanac.recipe_versions
	using (((owner_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM almanac.recipes r
  WHERE ((r.id = recipe_versions.recipe_id) AND almanac.can_access_from(r.owner_id, 'recipes', r.id, 'write'))))));

alter policy "recipe_versions_insert" on almanac.recipe_versions
	with check (((owner_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM almanac.recipes r
  WHERE ((r.id = recipe_versions.recipe_id) AND ((r.owner_id = auth.uid()) OR almanac.can_access_from(r.owner_id, 'recipes', r.id, 'write')))))));

alter policy "recipe_versions_select" on almanac.recipe_versions
	using ((EXISTS ( SELECT 1
   FROM almanac.recipes r
  WHERE ((r.id = recipe_versions.recipe_id) AND ((r.owner_id = auth.uid()) OR almanac.can_access_from(r.owner_id, 'recipes', r.id, 'read'))))));

alter policy "recipes_select" on almanac.recipes
	using (((archived_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'recipes', id, 'read'))));

alter policy "recipes_update" on almanac.recipes
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'recipes', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'recipes', id, 'write')));

alter policy "shopping_items_select" on almanac.shopping_items
	using (((archived_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'shopping_items', id, 'read'))));

alter policy "shopping_items_update" on almanac.shopping_items
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'shopping_items', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'shopping_items', id, 'write')));

alter policy "sleep_logs_select" on almanac.sleep_logs
	using (((deleted_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'sleep', id, 'read'))));

alter policy "sleep_logs_update" on almanac.sleep_logs
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'sleep', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'sleep', id, 'write')));

alter policy "tasks_select" on almanac.tasks
	using (((deleted_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'tasks', id, 'read'))));

alter policy "tasks_update" on almanac.tasks
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'tasks', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'tasks', id, 'write')));

alter policy "transactions_select" on almanac.transactions
	using (((deleted_at IS NULL) AND ((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'finance', id, 'read'))));

alter policy "transactions_update" on almanac.transactions
	using (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'finance', id, 'write')))
	with check (((owner_id = auth.uid()) OR almanac.can_access_from(owner_id, 'finance', id, 'write')));

commit;
