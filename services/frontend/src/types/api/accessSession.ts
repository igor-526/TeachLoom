export type AccessSessionDto = {
  id: string;
  started_at: string;
  last_seen_at: string;
  duration_seconds: number;
  first_ip: string | null;
  last_ip: string | null;
  user_agent: string | null;
  ping_count: number;
};

export type ProjectAccessSessionsDto = {
  access_id: string;
  access_name: string | null;
  access_created_at: string;
  sessions: AccessSessionDto[];
};

/** Полуинтервал [from, to) запроса статистики; границы — локальные полуночи браузера. */
export type AccessSessionsPeriod = {
  from: Date;
  to: Date;
};
