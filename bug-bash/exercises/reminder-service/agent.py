UNITS = [
    unit("make_senders", about="makes a send function for every channel", match=[r"\bsenders?\b", r"\b(each|every|the right|its own) channel\b", r"\bgateways?\b"]),
    unit("shorten", about="cuts a text that is too long", match=[r"\btoo long\b", r"\blong texts?\b", r"\blimits?\b"]),
    unit("Scheduler.at", about="adds a job for a certain time", match=[r"\badd(s|ing)? a job\b"]),
    unit("Scheduler.run_due", about="runs the jobs whose time has come", match=[r"\bjobs? (that|which) (is|are) due\b", r"\bdue jobs?\b", r"\bscheduler\b"]),
    unit("ReminderService.remind", about="takes a request from the app", match=[r"\brequests?\b", r"\b(the same|known) keys?\b"]),
    unit("ReminderService.tick", about="sends what is due, once a minute", match=[r"\bonce a minute\b"]),
]

RULES = [
    rule("own_channel", "make_senders", 0,
         say="gives every function its own channel and gateway",
         naive="lets all functions use the last channel of the loop",
         ask="Which channel does a function take when it's called after the loop?",
         match=[r"\bchannel\b.{0,30}\b(asked for|wanted|requested|right|own|chosen)\b", r"\b(own|right|correct) (channel|gateway|value|deliver)\w*", r"\blate[- ]binding\b", r"\bclosures?\b", r"\bdefault (argument|parameter|value)s?\b",
                r"\bdeliver ?= ?deliver\b", r"\bchannel ?= ?channel\b", r"\blast (channel|gateway|one|round)\b", r"\b(bind|binds|capture|captures|remember|remembers|keep|keeps)\b.{0,40}\b(channel|deliver|gateway|value)\w*"],
         like=["each send function has to remember its own channel and deliver function",
               "all senders use the last gateway of the loop, bind the values with default arguments"]),
    rule("all_due", "Scheduler.run_due", 2,
         say="runs all jobs that are due, from a copy of the list",
         naive="removes jobs from the list that it's looping over",
         ask="What happens when two jobs are due at the same time?",
         match=[r"\b(every|all|each) (the )?(due )?jobs?\b", r"\b(two|2|several|many) (jobs|reminders)\b", r"\bcopy\b", r"\blist\(self\.waiting\)", r"\bskip(s|ped|ping)?\b", r"\b(remov|delet)\w* .{0,40}\b(loop|iterat|walk)\w*", r"\b(loop|iterat|walk)\w* .{0,40}\b(remov|delet)\w*",
                r"\bsame time\b"],
         like=["loop over a copy because entries are removed on the way",
               "when several jobs are due, none of them may be left for the next minute"]),
    rule("once_per_key", "ReminderService.remind", 3,
         say="remembers the key of every request that it has accepted",
         naive="never remembers a key",
         ask="What happens if the app sends the same request again?",
         match=[r"\b(remember|store|save|keep|note|add|record|learn)\w* .{0,30}\bkeys?\b", r"\bkeys?\b.{0,40}\b(remember|store|save|saved|added|again|twice|second time|known)\w*", r"\bknown\.add\b", r"\bidempoten\w*", r"\b(same|repeated|duplicate) (request|key)s?\b",
                r"\brequests?\b.{0,30}\b(again|twice)\b"],
         like=["add the key to the known ones once the reminder is planned",
               "if the app repeats a request, no second reminder is planned"]),
]

FOLLOWUPS = [
    "The server restarts at 8:59. Which reminders are lost, and what would you change so that none are?",
    "The SMS provider has a problem, and `deliver` raises an error at 9:00. What happens to the reminders after that one? What should happen?",
    "`known` grows with every request and never gets smaller. When does that hurt, and which keys could you forget?",
]

TRY = """python -c "from channels import make_senders; make_senders({'mail': lambda *m: print('mail'), 'sms': lambda *m: print('sms')})['mail']('ana', 'Hi')" """
