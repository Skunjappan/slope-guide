# Names, ratings (1 green, 2 blue, 4 black) and grooming from alta.com/lift-terrain-status, read Dec 28, 2026 before the lifts opened.
# Run by run openings are not loaded: that page shows every run closed until about 9 am.
G='''Patsey Marley|Crooked Mile|Sugar Way|Dipsy Doodle|Sunnyside|Home Run|Over the River'''
B='''Sleepy Hollow|Upper Big Dipper|Big Dipper|Rock N' Roll|3 Bears|Devil's Elbow|Rollercoaster|East Baldy Traverse|Devil's Way|Mambo|Main Street|Strawberry|Corkscrew|Meadow|Aggie's Alley|Taint'''
K='''Collin's Face|High Main Street|Nina's|Sugar Bowl|Upper Sleepy Hollow'''
B0='''Blue Bell|Race Hill|Razor Back|Race Course Saddle|Saddle Traverse|Lower Rustler|Ballroom'''
K0='''Vail Ridge|Challenger|No. 9 Express|Vicky's|Catherine's Outrun|Last Chance|Snowshoe Hill|Sunset|So Long|Sidewinder|Back Forty|Spiney Chutes|Piney Glade|Supreme Challenge|Hammer Head|Aviary|East Castle|Castle Apron|Devil's Castle|Gravy Boat|Extrovert|Amen|Supreme Access|Cecret Chutes|Cabin Hill|Cecret Saddle|Chartreuse|Glory Gulch|Running Dog Nose|Glory Hole|Yellow Trail|East Greeley|East Baldy|Baldy Chutes|Rustler Four|Race Course|Spring Valley|Sunspot|Lower Sunspot|Eddie's High Nowhere|Gunsight|High Greeley|Greeley Bowl|Greeley Hill|High Traverse|High Race Course|High Sunspot|Spruces|Columbine|Watson Line|Annie's|Jake's|No Name|Santa Claus|Jitterbug|Christmas Tree|Stone Crusher|Lone Pine|Alf's High Rustler|Regal Chute|Hourglass Chute|Eagle's Nest|North Rustler|High Nowhere|180 Bend|West Rustler|Fred's Slot|Harold's|Shoulder Traverse|Baldy Shoulder|Tombstone|Blitz|Stimulation|Johnson's Warm-up|Punch Bowl|Bear Paw|Rock Gully|Wildcat Face|Wildcat Bowl|Westward Ho|Blackjack/Snowbird Return'''
RUNS=[(n,d,g) for s,d,g in((G,1,1),('Summer Road',1,0),(B,2,1),(K,4,1),(B0,2,0),(K0,4,0)) for n in s.split('|')]
# spelled differently in OpenStreetMap: {map name: resort name}
ALIAS={'Patsy Marley':'Patsey Marley','Albion Basin Road':'Summer Road',"Rock 'n Roll":"Rock N' Roll",'Three Bears':'3 Bears',"Catherine's Out Run":"Catherine's Outrun",'Collins Face':"Collin's Face","Nina's Curve":"Nina's",'180° Bend':'180 Bend',"Harold's Traverse":"Harold's",'Lower Baldy Shoulder':'Baldy Shoulder','Tombstone Too':'Tombstone','Santa Clause':'Santa Claus','Spiney Chutes Area':'Spiney Chutes','Blackjack Snowbird Return':'Blackjack/Snowbird Return','High Traverse (Upper Level)':'High Traverse','Ballroom Traverse':'Ballroom'}
# areas and gates the resort lists as closed; the rest are "scheduled"
CLOSED={"Devil's Castle",'Mount Baldy','West Baldy','Baldy Chutes','Main Chute','Little Chute','East Castle','Castle Apron','Keyhole Chute','The Keyhole','Blackjack Traverse','Sugarloaf Connector','High Baldy Traverse','Mid-Baldy Traverse'}
# short climbs people sidestep or walk to reach terrain, so the router may go up them
HIKE={"Catherine's Area Traverse",'Yellow Trail Sidestep'}
# ((from, 0 its top or 1 its bottom), to)
JOINS=[(('Collins',0),'Yellow Trail Sidestep'),(('Supreme',0),"Catherine's Area Traverse"),(('Yellow Trail Sidestep',0),'Yellow Trail'),(('Yellow Trail Sidestep',0),'East Greeley'),(('Albion Basin Road',1),'Big Griz')]
NOTE="Only Alta's longer closures are loaded: Mount Baldy, Devil's Castle, East Castle and the Snowbird gates. Its daily run openings are not, so check alta.com and the signs."
# an old slur the resort does not use; drawn without a name
UNNAMED={'White Squaw Area'}
