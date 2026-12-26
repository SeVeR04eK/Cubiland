// What people do on Cubiland, as k6 runs it: https://grafana.com/docs/k6
import { check, group, sleep } from 'k6';
import http from 'k6/http';

const SITE = 'https://localhost:8443';
const API = `${SITE}/api/v1`;
const PEOPLE = Number(__ENV.PEOPLE);
const PASSWORD = 'right up right down';
const COURSE = '27bae468-cb26-4ba9-ade5-fdb35b84b733';

export const options = {
  // The fixed address of Nginx, which answers only to the name of the site.
  hosts: { 'localhost:8443': '172.30.80.10:8443' },
  insecureSkipTLSVerify: true,
  scenarios: {
    // Two of three only look around; the others have an account and train.
    visitors: people(visit, (PEOPLE * 2) / 3),
    members: people(train, PEOPLE / 3),
  },
  thresholds: {
    checks: ['rate>0.99'],
    'http_req_duration{kind:page}': ['p(95)<100'],
    'http_req_duration{kind:api}': ['p(95)<300'],
    'http_req_duration{kind:sign-in}': ['p(95)<1000'],
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

function people(does, count) {
  return {
    executor: 'ramping-vus',
    exec: does.name,
    startVUs: 0,
    stages: [
      { duration: '15s', target: Math.round(count) },
      { duration: '45s', target: Math.round(count) },
    ],
    gracefulStop: '5s',
  };
}

const headers = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

function get(paths, token) {
  const responses = http.batch(
    paths.map((path) => [
      'GET',
      `${API}${path}`,
      null,
      { headers: headers(token), tags: { kind: 'api', name: path } },
    ]),
  );
  for (const response of responses)
    check(response, { 'was answered': ({ status }) => status === 200 });
  return responses;
}

function post(path, body, token, kind = 'api') {
  const response = http.post(`${API}${path}`, JSON.stringify(body), {
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    tags: { kind, name: path },
  });
  check(response, {
    'was accepted': ({ status }) => status >= 200 && status < 300,
  });
  return response;
}

function openPage(path) {
  const response = http.get(`${SITE}${path}`, {
    headers: headers(),
    tags: { kind: 'page', name: 'page' },
  });
  check(response, { 'was answered': ({ status }) => status === 200 });
}

/** Counting a visit, as the app does for every page. */
const countPage = (page) => post('/page-views', { page });

/** People read, choose and solve between two clicks. */
const pause = () => sleep(2 + Math.random() * 4);

export function visit() {
  openPage('/');
  countPage('/');
  pause();
  get(['/courses?limit=100&offset=0']);
  countPage('/courses');
  pause();
  get([`/courses/${COURSE}`, `/courses/${COURSE}/sections`]);
  countPage(`/courses/${COURSE}`);
  pause();
}

let token;

export function train() {
  if (!token) {
    openPage('/login');
    const email = `cuber${(__VU % 150) + 1}@example.test`;
    const answer = post(
      '/auth/login',
      { identifier: email, password: PASSWORD },
      undefined,
      'sign-in',
    );
    if (answer.status !== 200) return pause();
    token = answer.json('access_token');
    get(['/users/me', '/shop/look'], token);
  }
  group('overview', () => {
    get(['/courses?limit=100&offset=0'], token);
    get([`/courses/${COURSE}/sections`, `/courses/${COURSE}/progress`], token);
    get(
      [
        '/learning/streak?time_zone=Europe%2FKyiv',
        '/statistics/times',
        '/users/me/settings',
        '/solves?limit=5&offset=0',
      ],
      token,
    );
    countPage('/');
  });
  pause();
  group('timer', () => {
    get(['/solve-sessions?limit=100&offset=0'], token);
    for (let solve = 0; solve < 3; solve += 1) {
      pause();
      post(
        '/solves',
        {
          duration_ms: 15000 + Math.round(Math.random() * 5000),
          penalty: 'NONE',
          scramble: "R U R'",
          solved_at: new Date().toISOString(),
        },
        token,
      );
      get(['/statistics/overview', '/statistics/times'], token);
    }
    countPage('/timer');
  });
  pause();
  group('statistics', () => {
    get(
      [
        '/statistics/overview',
        '/statistics/times',
        '/statistics/trends',
        '/progression/achievements',
      ],
      token,
    );
    countPage('/statistics');
  });
  pause();
}
