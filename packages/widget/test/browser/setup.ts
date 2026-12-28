// A browser remembers only the first 250 files a page loads, and unbundled that is less than the widget has.
performance.setResourceTimingBufferSize(10_000)
