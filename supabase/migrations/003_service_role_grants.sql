-- Allow the server-only Supabase secret key (service_role) to access app tables.
-- Anonymous and authenticated access remains restricted by the existing grants and RLS policies.
grant all privileges on table
  public.tours,
  public.bookings,
  public.booking_status_history,
  public.managers,
  public.company_settings,
  public.sales_points,
  public.bot_sessions,
  public.admin_action_history
to service_role;

grant usage, select on all sequences in schema public to service_role;
