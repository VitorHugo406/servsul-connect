import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// "Comunicados": the system sender of every automation (migration 20261109030000_system_sender).
const SYSTEM_SENDER_ID = '00000000-0000-0000-0000-0000000000c1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const now = new Date();
    const brasiliaOffset = -3;
    const brasiliaTime = new Date(now.getTime() + brasiliaOffset * 60 * 60 * 1000);
    const currentHour = String(brasiliaTime.getUTCHours()).padStart(2, '0');
    const currentMinute = String(brasiliaTime.getUTCMinutes()).padStart(2, '0');
    const currentTime = `${currentHour}:${currentMinute}`;
    const currentWeekday = brasiliaTime.getUTCDay();
    const currentMonthDay = brasiliaTime.getUTCDate();

    const today = brasiliaTime.toISOString().slice(0, 10);
    // Send anything whose time already passed today and wasn't sent yet (robust to missed cron ticks)
    const { data: summaries, error } = await admin
      .from('scheduled_summaries')
      .select('*')
      .eq('is_active', true)
      .lte('send_time', currentTime)
      .or(`last_sent_on.is.null,last_sent_on.lt.${today}`);

    if (error) throw error;

    let sent = 0;

    for (const summary of (summaries || [])) {
      // Check frequency match
      if (summary.frequency === 'weekly' && summary.weekday !== currentWeekday) continue;
      if (summary.frequency === 'monthly' && summary.month_day !== currentMonthDay) continue;
      // "Segunda a sexta" daily summaries (mobile app) skip weekends
      if (summary.weekdays_only && (currentWeekday === 0 || currentWeekday === 6)) continue;
      // Claim it first so parallel runs don't double-send
      const { data: claimed } = await admin.from('scheduled_summaries').update({ last_sent_on: today })
        .eq('id', summary.id).or(`last_sent_on.is.null,last_sent_on.lt.${today}`).select('id');
      if (!claimed?.length) continue;

      // The summary is posted by "Comunicados" (system sender); the creator must still exist.
      const { data: adminProfile } = await admin
        .from('profiles')
        .select('id, name, display_name')
        .eq('user_id', summary.created_by)
        .single();

      if (!adminProfile) continue;

      // Get member profile IDs based on target type
      let memberProfileIds: string[] = [];

      if (summary.target_type === 'group') {
        const { data: members } = await admin
          .from('private_group_members')
          .select('profile_id')
          .eq('group_id', summary.target_id);
        memberProfileIds = (members || []).map(m => m.profile_id);
      } else if (summary.target_type === 'sector') {
        const { data: profiles } = await admin
          .from('profiles')
          .select('id')
          .eq('sector_id', summary.target_id)
          .eq('is_active', true);
        
        // Also get users with this as additional sector
        const { data: additionalUsers } = await admin
          .from('user_additional_sectors')
          .select('user_id')
          .eq('sector_id', summary.target_id);
        
        const additionalProfileIds: string[] = [];
        if (additionalUsers && additionalUsers.length > 0) {
          const { data: addProfiles } = await admin
            .from('profiles')
            .select('id')
            .in('user_id', additionalUsers.map(u => u.user_id));
          if (addProfiles) additionalProfileIds.push(...addProfiles.map(p => p.id));
        }

        memberProfileIds = [
          ...(profiles || []).map(p => p.id),
          ...additionalProfileIds,
        ];
        memberProfileIds = [...new Set(memberProfileIds)];
      }

      if (memberProfileIds.length === 0) continue;

      // Get member profiles
      const { data: memberProfiles } = await admin
        .from('profiles')
        .select('id, name, display_name, avatar_url')
        .in('id', memberProfileIds);

      if (!memberProfiles || memberProfiles.length === 0) continue;

      const metrics: string[] = Array.isArray(summary.metrics) ? summary.metrics : [];

      // Period in São Paulo time (UTC-3, no DST): daily = TODAY from 00:00 until now (the summary goes out in the
      // evening of the day it describes), weekly = the last 7 days, monthly = the whole previous month.
      const DAY = 24 * 60 * 60 * 1000;
      const spY = brasiliaTime.getUTCFullYear(), spM = brasiliaTime.getUTCMonth(), spD = brasiliaTime.getUTCDate();
      const todayStart = new Date(Date.UTC(spY, spM, spD, 3, 0, 0));
      let periodStart: Date, periodEnd: Date;
      if (summary.frequency === 'monthly') {
        periodStart = new Date(Date.UTC(spY, spM - 1, 1, 3, 0, 0));
        periodEnd = new Date(Date.UTC(spY, spM, 1, 3, 0, 0) - 1);
      } else if (summary.frequency === 'weekly') {
        periodStart = new Date(todayStart.getTime() - 6 * DAY);
        periodEnd = new Date(todayStart.getTime() + DAY - 1);
      } else {
        periodStart = todayStart;
        periodEnd = new Date(todayStart.getTime() + DAY - 1);
      }

      // Gather data per member
      const memberStats: {
        name: string;
        photo: string | null;
        completedOnTime: number;
        completedLate: number;
        pendingTasks: number;
        overdueTasks: number;
        totalMessages: number;
      }[] = [];

      for (const mp of memberProfiles) {
        const stats = {
          name: mp.display_name || mp.name,
          photo: typeof mp.avatar_url === 'string' && /^https:\/\//.test(mp.avatar_url) ? mp.avatar_url : null,
          completedOnTime: 0,
          completedLate: 0,
          pendingTasks: 0,
          overdueTasks: 0,
          totalMessages: 0,
        };

        if (metrics.includes('completed_on_time') || metrics.includes('completed_late')) {
          const { data: tasks } = await admin
            .from('tasks')
            .select('id, completed_late')
            .eq('assigned_to', mp.id)
            .eq('is_archived', false)
            .eq('is_template', false)
            .gte('completed_at', periodStart.toISOString())
            .lte('completed_at', periodEnd.toISOString());

          if (tasks) {
            stats.completedOnTime = tasks.filter(t => !t.completed_late).length;
            stats.completedLate = tasks.filter(t => t.completed_late).length;
          }
        }

        // Pendentes / Vencidas = only cards DUE IN THE PERIOD (the day, the week, the month) that are still open,
        // never the person's whole backlog. A date-only due date (00:00 São Paulo) is due until the end of that day.
        if (metrics.includes('pending_tasks') || metrics.includes('overdue_tasks')) {
          const { data: pendingTasks } = await admin
            .from('tasks')
            .select('id, due_date')
            .eq('assigned_to', mp.id)
            .eq('is_archived', false)
            .eq('is_template', false)
            .is('completed_at', null)
            .gte('due_date', periodStart.toISOString())
            .lte('due_date', periodEnd.toISOString());

          if (pendingTasks) {
            stats.pendingTasks = pendingTasks.length;
            stats.overdueTasks = pendingTasks.filter(t => {
              const d = new Date(t.due_date);
              const dateOnly = d.getUTCHours() === 3 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
              return (dateOnly ? d.getTime() + DAY : d.getTime()) <= now.getTime();
            }).length;
          }
        }

        if (metrics.includes('total_messages')) {
          let msgQ = admin
            .from('messages')
            .select('id', { count: 'exact', head: true })
            .eq('author_id', mp.id);
          msgQ = msgQ.gte('created_at', periodStart.toISOString()).lte('created_at', periodEnd.toISOString());

          let dmQ = admin
            .from('direct_messages')
            .select('id', { count: 'exact', head: true })
            .eq('sender_id', mp.id);
          dmQ = dmQ.gte('created_at', periodStart.toISOString()).lte('created_at', periodEnd.toISOString());

          const gmQ = admin
            .from('private_group_messages')
            .select('id', { count: 'exact', head: true })
            .eq('sender_id', mp.id)
            .gte('created_at', periodStart.toISOString()).lte('created_at', periodEnd.toISOString());

          const [{ count: msgCount }, { count: dmCount }, { count: gmCount }] = await Promise.all([msgQ, dmQ, gmQ]);

          stats.totalMessages = (msgCount || 0) + (dmCount || 0) + (gmCount || 0);
        }

        memberStats.push(stats);
      }

      // Structured message: rendered as a table card (SummaryCard.tsx) on the PC chat and in the mobile app
      const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      let periodLabel = fmt(now);
      if (summary.frequency === 'monthly') {
        const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
        const pm = (spM + 11) % 12;
        periodLabel = `${months[pm]} de ${spM === 0 ? spY - 1 : spY}`;
      } else if (summary.frequency === 'weekly') {
        periodLabel = `${fmt(periodStart)} a ${fmt(now)}`;
      }
      let targetName = '';
      if (summary.target_type === 'sector') {
        const { data: sec } = await admin.from('sectors').select('name').eq('id', summary.target_id).maybeSingle();
        targetName = sec?.name || '';
      } else if (summary.target_type === 'group') {
        const { data: grp } = await admin.from('private_groups').select('name').eq('id', summary.target_id).maybeSingle();
        targetName = grp?.name || '';
      }
      memberStats.sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'));
      const payload = {
        v: 2,
        f: summary.frequency === 'weekly' || summary.frequency === 'monthly' ? summary.frequency : 'daily',
        t: targetName,
        p: periodLabel,
        m: metrics,
        r: memberStats.map((ms) => [ms.name, ms.photo, ms.completedOnTime, ms.completedLate, ms.pendingTasks, ms.overdueTasks, ms.totalMessages]),
      };
      const messageContent = 'ewvon-summary:' + JSON.stringify(payload);

      // Send message to the target
      if (summary.target_type === 'group') {
        const { error: insErr } = await admin.from('private_group_messages').insert({
          group_id: summary.target_id,
          sender_id: SYSTEM_SENDER_ID,
          content: messageContent,
        });
        if (insErr) console.error('summary group insert error', insErr); else sent++;
      } else if (summary.target_type === 'sector') {
        const { error: insErr } = await admin.from('messages').insert({
          sector_id: summary.target_id,
          author_id: SYSTEM_SENDER_ID,
          content: messageContent,
          company_id: summary.company_id,
        });
        if (insErr) console.error('summary sector insert error', insErr); else sent++;
      }
    }

    return new Response(
      JSON.stringify({ sent, checked: (summaries || []).length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error sending scheduled summaries:', error);
    return new Response(
      JSON.stringify({ error: 'Erro interno do servidor' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
