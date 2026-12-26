import type { coursesQuery } from '@/features/learning';

type Courses = Awaited<ReturnType<NonNullable<ReturnType<typeof coursesQuery>['queryFn']>>>;

const COURSE = /^\/courses\/([^/]+)(?:\/lessons\/([^/]+)(\/complete)?)?$/;

/** How pages are called in the report: a course or lesson by its title, others by their path. */
export function pageNames(courses: Courses): (path: string) => string {
  return (path) => {
    const [, courseId, lessonId, isCompletion] = COURSE.exec(path) ?? [];
    const course = courses.find(({ id }) => id === courseId);
    if (!course) return path;
    if (lessonId === undefined) return course.title;
    const lesson = course.sections
      .flatMap((section) => section.lessons)
      .find(({ id }) => id === lessonId);
    if (!lesson) return path;
    return `${course.title}: ${lesson.title}${isCompletion ? ', completed' : ''}`;
  };
}
