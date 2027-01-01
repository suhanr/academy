/** Notices and homework of a course: those for everybody in it, and those for the student's own slot. */
export const ownSlot = (userId: string) => ({
  course: { enrollments: { some: { userId } } },
  OR: [{ batchId: null }, { batch: { enrollments: { some: { userId } } } }],
});
