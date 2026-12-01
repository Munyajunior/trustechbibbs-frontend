import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { VirtualClasses } from "@/components/features/virtual-classes";
import {
  joinLearningVirtualClass, listLearningVirtualClasses, type LearningVirtualClass,
} from "@/lib/api/learning";

jest.mock("@/lib/api/learning", () => ({
  ...jest.requireActual("@/lib/api/learning"),
  listLearningVirtualClasses: jest.fn(),
  joinLearningVirtualClass: jest.fn(),
}));

const meeting = (): LearningVirtualClass => ({
  id: "session-1", course_id: "course-1", title_en: "Live tutorial", title_fr: "Tutoriel en direct",
  starts_at: new Date(Date.now() - 60_000).toISOString(),
  ends_at: new Date(Date.now() + 60 * 60_000).toISOString(),
  provider: "JITSI", join_url: null, is_published: true,
});

beforeEach(() => jest.resetAllMocks());

it("releases a student meeting link only after the checked join call", async () => {
  jest.mocked(listLearningVirtualClasses).mockResolvedValue([meeting()]);
  jest.mocked(joinLearningVirtualClass).mockResolvedValue({
    join_url: "https://meet.jit.si/classroom", checked_in_at: new Date().toISOString(),
  });
  render(<VirtualClasses courseId="course-1" token="token" locale="en" canEdit={false} />);
  expect(await screen.findByText("Live tutorial")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Open meeting" })).not.toBeInTheDocument();
  const join = screen.getByRole("button", { name: "Request meeting link" });
  await waitFor(() => expect(join).toBeEnabled());
  fireEvent.click(join);
  expect(joinLearningVirtualClass).toHaveBeenCalledWith("course-1", "session-1", "token", "en");
  expect(await screen.findByRole("link", { name: "Open meeting" })).toHaveAttribute(
    "href", "https://meet.jit.si/classroom",
  );
});
