import { learningVideoEmbed } from "@/lib/learning-video";

describe("learning video embeds", () => {
  it("uses fixed player origins for supported lessons", () => {
    expect(learningVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=20"))
      .toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(learningVideoEmbed("https://youtu.be/dQw4w9WgXcQ"))
      .toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(learningVideoEmbed("https://vimeo.com/12345678"))
      .toBe("https://player.vimeo.com/video/12345678");
  });

  it("leaves other links as ordinary links", () => {
    expect(learningVideoEmbed("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(learningVideoEmbed("https://youtube.com/watch?v=<script>" )).toBeNull();
    expect(learningVideoEmbed("http://vimeo.com/12345678")).toBeNull();
    expect(learningVideoEmbed("https://example.com/lecture")).toBeNull();
  });
});
