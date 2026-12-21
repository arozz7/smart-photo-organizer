# Log what stops the fast quit

In the 0.8.52 session the quit took about 9 s although only background work looked to be in line (a caption and a face check): `stopIfOnlyBackgroundWork` did not end the engine and said nothing. It now logs the count and command names of the requests that stopped it, so the next quit log shows which foreground request was pending. No behaviour change.
