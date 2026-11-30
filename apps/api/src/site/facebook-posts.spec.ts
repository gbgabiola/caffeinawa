import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DEFAULT_SITE_SETTINGS, isFacebookPostUrl } from '@caffeinawa/types';
import { UpdateSiteDto } from './update-site.dto.js';

describe('Facebook post URLs', () => {
  it.each([
    'https://www.facebook.com/caffeinawa/posts/pfbidExample123',
    'https://www.facebook.com/caffeinawa/posts/a-caption/122189614640425303/',
    'https://www.facebook.com/reel/2782273368802207/',
    'https://www.facebook.com/caffeinawa/videos/a-caption/2782273368802207/',
    'https://www.facebook.com/video.php?v=2782273368802207',
    'https://facebook.com/123456789/posts/987654321/',
    'https://www.facebook.com/photo.php?fbid=123456789&set=a.987654321',
    'https://www.facebook.com/permalink.php?story_fbid=pfbidExample123&id=123456789',
  ])('accepts public post permalink shapes %s', async (url) => {
    expect(isFacebookPostUrl(url)).toBe(true);
    expect(
      await validate(
        plainToInstance(UpdateSiteDto, {
          ...DEFAULT_SITE_SETTINGS,
          facebookPostUrl1: url,
        }),
      ),
    ).toHaveLength(0);
  });
  it.each([
    '',
    'javascript:alert(1)',
    'https://www.facebook.com.evil.example/caffeinawa/posts/123',
    'https://user:password@www.facebook.com/caffeinawa/posts/123',
    'https://www.facebook.com/share/p/123/',
    'https://www.facebook.com/caffeinawa',
    'https://www.facebook.com/photo.php?fbid=not-an-id',
    'https://www.facebook.com/caffeinawa/posts/123#fragment',
    'https://www.facebook.com:444/caffeinawa/posts/123',
  ])('does not treat unsafe or non-post links as posts %s', (url) =>
    expect(isFacebookPostUrl(url)).toBe(false),
  );
});
