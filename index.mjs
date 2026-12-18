import express from 'express';
import mysql from 'mysql2/promise';
import bcrypt, { hash } from 'bcrypt';
import session from 'express-session';
const apiKey ='noms_sk_live_FoTIGZOiCqxB9lF4ahAtBodr25NVAsle3sfwiF' 
const app = express();


app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use((req, res, next) => {
   
    next();
});


//for Express to get values using the POST method
app.use(express.urlencoded({extended:true}));

//setting up database connection pool, replace values in red
const pool = mysql.createPool({
    host: "e11wl4mksauxgu1w.cbetxkdyhwsb.us-east-1.rds.amazonaws.com",
    user: "zi149p4frap6nx7f",
    password: "un1jpam7csvxvn70",
    database: "vkestfncqsoesm0v",
    connectionLimit: 10,
    waitForConnections: true
});

//initialize this server app to use sessions
app.set('trust proxy', 1) // trust first proxy
app.use(session({
    secret: 'baking-is-my-passion',
    resave: false,
    saveUninitialized: true,
}));

/**
 * Routes!
 */
app.get('/', isUserAuthenticated, (req, res) => {
  res.render('home.ejs');
  
});

app.get('/login', async (req, res) => {
    res.render('login.ejs');
  
});

app.post('/login', async (req, res) => {

    //retrieving the entered (guessed)
    //username and password from the form
    let username = req.body.username;
    let password = req.body.password;

    //select the user that matches the username 
    //typed in the form
    let checkUserQuery = 
    `SELECT * FROM Login 
    WHERE username = ?`;

    let params = [username];
    let [ rows ] = await pool.query(checkUserQuery, params);

    //if no user is found, we know they
    //typed in the wrong username
    if (rows.length == 1
         && await bcrypt.compare(password, rows[0].password)) {    
        
        req.session.authenticated = true;
        req.session.role = rows[0].type;
        req.session.username = username;
        req.session.userID = rows [0].userID;
        
        res.redirect('/');
    } else {
        res.render('login.ejs', {error : 'Bad.'});
    }



    //if they have the right username and password
    //then i'll let them see the home page
    //which is the only page that has a link 
    //to the quotes list
})

app.get('/signup', (req, res) => {
    res.render('signup.ejs');
})

app.post('/createUser', async (req, res) => {
    let username = req.body.username;
    let password = req.body.password;

    let createUserSql = `INSERT INTO Login (username, password) 
               VALUES (?, ?)`;

    let hashedPassword = await bcrypt.hash(password, 10);
    let params = [username, hashedPassword];

    const [rows] = await pool.query(createUserSql, params);

    res.redirect('/');

});

app.get('/menu', isUserAuthenticated, async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM Menu');

    const [favoriteRows] = await pool.query(
        'SELECT foodID FROM Favorites WHERE userID = ?',
        [req.session.userID]
    );

    const favorites = favoriteRows.map(item => Number(item.foodID));

    res.render('menu.ejs', {
        menu: rows,
        favorites: favorites
    });
});

app.post('/menu/filter', isUserAuthenticated, async (req, res) => {
    let filter = req.body.filter;
    console.log(filter);

    if(!filter) {
        res.redirect('/menu');
    }
    
    const [rows] = await pool.query('SELECT * FROM Menu WHERE type = ?', filter);

    const [favoriteRows] = await pool.query(
        'SELECT foodID FROM Favorites WHERE userID = ?',
        [req.session.userID]
    );

    const favorites = favoriteRows.map(item => Number(item.foodID));

    res.render('menu.ejs', {
        menu: rows,
        favorites: favorites
    });
});


// Add an item to favorites
app.post('/likeFood', isUserAuthenticated, async (req, res) => {
    try {
        const foodID = Number(req.body.foodID);

        await pool.query(
            'INSERT IGNORE INTO Favorites (userID, foodID) VALUES (?, ?)',
            [req.session.userID, foodID]
        );

        res.json({ successful: true });

    } catch (error) {
        console.log(error);
        res.status(500).json({ successful: false });
    }
});

// Remove an item from favorites
app.post('/unlikeFood', isUserAuthenticated, async (req, res) => {
    try {
        const foodID = Number(req.body.foodID);

        await pool.query(
            'DELETE FROM Favorites WHERE userID = ? AND foodID = ?',
            [req.session.userID, foodID]
        );

        res.json({ successful: true });

    } catch (error) {
        console.log(error);
        res.status(500).json({ successful: false });
    }
});

async function toggleFavorite(foodID, heart) {

    let isFavorite = heart.classList.contains('bi-heart-fill');

    let url = isFavorite ? '/unlikeFood' : '/likeFood';

    console.log("Heart clicked!");
    console.log("Food ID:", foodID);
    console.log("Sending request to:", url);

    try {
        let response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ foodID: foodID })
        });

        let result = await response.json();

        console.log("Server response:", result);

        if (response.ok && result.successful) {

            if (isFavorite) {
                heart.classList.replace('bi-heart-fill', 'bi-heart');
            } else {
                heart.classList.replace('bi-heart', 'bi-heart-fill');
            }

            console.log("Heart updated!");

        } else {
            console.log("Favorite was not saved.");
        }

    } catch (error) {
        console.log("Error:", error);
    }
}


app.get('/logout', isUserAuthenticated, async (req, res) => {
    //destroys the lockbox in locker thats assigned
    //to this user
    req.session.destroy(callback => {
        //callback is what happens after
        //redirect to the base route
        res.redirect('/');
    })
})

app.get('/admin', isUserAuthenticatedAdmin, async (req, res) => {
    let revanue = 0;

    let ordersQuery = 'SELECT * FROM `Order`';
    const [rows] = await pool.query(ordersQuery);
    for (let row of rows) {
        revanue = revanue + row.cost;
    }
    console.log(revanue);

    let usersQuery = `SELECT * FROM Login`;
    const [rows2] = await pool.query(usersQuery);

    let foodOrdersQuery = `SELECT * FROM FoodOrders`;
    const [rows3] = await pool.query(foodOrdersQuery);

    let foodsQuery = `Select * FROM Menu`;
    const [rows4] = await pool.query(foodsQuery);

    res.render("admin.ejs", {revanue: revanue, orders: rows, users: rows2, foodOrders: rows3, foods: rows4});
})




app.get('/order', isUserAuthenticated, async (req, res) => {
    const [rows] = await pool.query('SELECT * FROM Menu');

    res.render('order.ejs', { foods: rows });
});


app.post('/createOrder', isUserAuthenticated, async (req, res) => {
    const connection = await pool.getConnection();

    try {
        const items = req.body.items || {};


        // Get selected foods with quantities greater than 0
        const selectedItems = Object.entries(items)
            .filter(([key, quantity]) =>
                Number.isInteger(Number(quantity)) &&
                Number(quantity) > 0
            )
            .map(([key, quantity]) => ({
                foodID: Number(key.split('_')[0]),
                quantity: Number(quantity)
            }));

        console.log("Selected items:", selectedItems);

        if (selectedItems.length === 0) {
            return res.status(400).send('Please select at least one item.');
        }

        //gets prices from data base 
        await connection.beginTransaction();

        // Get food prices from Menu
        const foodIDs = selectedItems.map(item => item.foodID);
        const placeholders = foodIDs.map(() => '?').join(',');

        const [foods] = await connection.query(
            `SELECT foodID, cost FROM Menu
             WHERE foodID IN (${placeholders})`,
            foodIDs
        );

        console.log("Foods found in database:", foods);

        if (foods.length !== selectedItems.length) {
            throw new Error('One or more selected food items were not found.');
        }

        // Calculate total cost
        let totalCost = 0;

        for (let item of selectedItems) {
            const food = foods.find(
                food => Number(food.foodID) === item.foodID
            );

            totalCost += Number(food.cost) * item.quantity;
        }

        // Insert order into Order table using user ID
        const [orderResult] = await connection.query(
            'INSERT INTO `Order` (userId, cost) VALUES (?, ?)',
            [req.session.userID, totalCost]
        );

        const orderID = orderResult.insertId;

        // Insert food items into FoodOrders table
        // connects orderID, foodID, and quantity
        for (let item of selectedItems) {
            await connection.query(
                `INSERT INTO FoodOrders (orderID, foodID, quantity)
                 VALUES (?, ?, ?)`,
                [orderID, item.foodID, item.quantity]
            );
        }

        await connection.commit();

        let info = "Order placed successfully! Your order total is: $" + totalCost;

        res.render('orderConfirmation.ejs', {infoText: info});


    } catch (error) {
        await connection.rollback();

        console.error('CREATE ORDER ERROR:', error);

        res.status(500);

        let info = "Unable to place your order.";
        res.render('orderConfirmation.ejs', {infoText: info});

    } finally {
        connection.release();
    }
});

app.get('/generateUser', isUserAuthenticatedAdmin, async (req, res) => {
    generateUser();
    res.redirect('/admin');
});

app.post('/createOrder', (req, res) => 
{
    let order = req.body.order;
    let quantity = req.body.quantity;

    console.log(order);
    console.log(quantity);
});

app.get('/editOrder', isUserAuthenticated, async (req, res) => {

    let orderId = req.query.orderId;
    console.log("id: " + orderId);
    let orderObject = await getOrderById(orderId);
    console.log("order: " + orderObject);


    if (orderObject == null) {
        res.redirect('/error');
    } else {
        let foodsQuery = `Select * FROM Menu`;
        const [rows4] = await pool.query(foodsQuery);
        let foodsA = rows4;
        let foodOrdersA = await getFoodOrderData(orderId);
        console.log("foodOrders: " + foodOrdersA);
        let orderA = orderObject[0]; 

        res.render("editOrder.ejs", { foods: foodsA, foodOrders: foodOrdersA, order: orderA });
    }
});

app.post('/updateOrder', isUserAuthenticated, async (req, res) => {
    let newFoodArray = req.body.addedFoods;
    let orderID = req.body.orderID;
    let currentCost = req.body.cost;

    let newCost = parseInt(currentCost);

    for (let food of newFoodArray) {
        let foodQuery = 'Select * FROM Menu WHERE foodID = ?';
        let params = food;
        const [rows] = await pool.query(foodQuery, params);
        newCost += parseInt(rows[0].cost);
        let originalQuantity = rows[0].quantity;

        if (isUniqueFood(food, orderID)) {
            let updateFoodOrderSQL = `UPDATE FoodOrders SET quantity = quantity + ? WHERE orderID = ? and foodID = ?`;
            let foodOrderParams = [1, orderID, food];
            const [ rows2 ] = await pool.query(updateFoodOrderSQL, foodOrderParams);
        } else {
            let createFoodOrderSQL = `INSERT INTO FoodOrders (orderID, foodID, quantity) 
            VALUES (?, ?, ?)`;
            let foodOrderParams = [orderID, food, one];
            const [ rows3 ] = await pool.query(createFoodOrderSQL, foodOrderParams);
        }
    }

    let updateOrderSQL = 'UPDATE `Order` SET cost = ? Where orderID = ?';
    let orderParams = [newCost, orderID];
    const [ rows4 ] = await pool.query(updateOrderSQL, orderParams);

    res.redirect('/user');
});

app.post('/deleteOrder', isUserAuthenticated, async (req, res) => {
    let orderID = req.body.orderID;
    let orderParams = orderID;

    let removeFoodOrdersQuery = 'DELETE FROM FoodOrders WHERE orderID = ?';
    const [rows2] = await pool.query(removeFoodOrdersQuery, orderParams);

    let removeOrderQuery = 'DELETE FROM `Order` WHERE orderID = ?';
    const [rows] = await pool.query(removeOrderQuery, orderParams);
 
    res.redirect('/user');
});

app.get('/user', isUserAuthenticated, async (req, res) => {
    if (req.session.role === 1) {
        res.redirect('/admin');
    } else {
        let userIDQuery = 'SELECT userID From Login WHERE username = ?';
        let params0 = req.session.username;
        const [rows0] = await pool.query(userIDQuery, params0);
        let ordersQuery = 'SELECT * FROM `Order` WHERE userId = ?';
        let params1 = rows0[0].userID;
        const [rows] = await pool.query(ordersQuery, params1);

        let allFoodOrders = [];

        for (let row of rows) {
            let foodOrdersQuery = `SELECT * FROM FoodOrders where orderId = ?`;
            let params2 = row.orderID;
            const [rows2] = await pool.query(foodOrdersQuery, params2);

            for (let i = 0; i < rows2.length; i++) {
                console.log(i);
                allFoodOrders[allFoodOrders.length] = rows2[i];
            }

        
        }
        

        let foodsQuery = `Select * FROM Menu`;
        const [rows3] = await pool.query(foodsQuery);



        res.render("user.ejs", {orders: rows, foodOrders: allFoodOrders, foods: rows3, username: req.session.username})
    }
});

app.get('/editUser', isUserAuthenticated, async (req, res) => {
    let username = req.query.username;
    if (username != req.session.username) {
        req.render('error.ejs');
    } else {
        let userQuery = 'SELECT * FROM Login WHERE username = ?';
        let params = username;
        const[rows] = await pool.query(userQuery, params);

        res.render("editUser.ejs", {user: rows[0]});
    }
});

app.post('/updateUsername', isUserAuthenticated, async (req, res) => {
    let userID = req.body.userID;
    let newUsername = req.body.username;

    if (newUsername.length === 0) {
        res.render('error.ejs');
    } 

    let updateUsernameQuery = 'UPDATE Login SET username = ? Where userID = ?';
    let params = [newUsername, userID];
    const [rows] = await pool.query(updateUsernameQuery, params);

    res.render('user.ejs');
});

app.post('/updatePassword', isUserAuthenticated, async (req, res) => {
    let userID = req.body.userID;
    console.log("id is: " + userID);
    let oldPassword = req.body.passwordOrig;
    let newPassword = req.body.passwordNew;

    if (oldPassword.length === 0 || newPassword.length === 0) {
        res.render('error.ejs');
    } 

    let checkUserQuery = 
    `SELECT * FROM Login 
    WHERE userId = ?`;

    let params = [userID];
    const [ rows ] = await pool.query(checkUserQuery, params);
    if (await bcrypt.compare(oldPassword, rows[0].password)) {    
        
    let updatePasswordQuery = 'UPDATE Login SET password = ? WHERE userID = ?';
    let hashedPassword = await bcrypt.hash(newPassword, 10);
    console.log(hashedPassword);
    let params = [hashedPassword, userID];

    const [rows1] = await pool.query(updatePasswordQuery, params);
     
        res.redirect('/user');
    } else {
        res.render('error.ejs');
    }
});


/**
 * Helper Functions
 */

async function getFoodOrderData(orderID) {
    let foodOrderQuery = `SELECT * FROM FoodOrders WHERE orderID = ?`;
    let params = [orderID];
    const [ rows ] = await pool.query(foodOrderQuery, params);

    return rows;
}

async function getOrderById(orderID) {
    let ordersQuery = 'SELECT * FROM `Order` WHERE orderId = ?';
    let params = orderID;
    const [rows] = await pool.query(ordersQuery, params);
    console.log(rows[0].cost);
    return rows;
}

async function isUniqueFood(foodID, orderID) {
    let foodOrders = await getFoodOrderData(orderID);
    console.log("fo " + foodOrders);

    for(let foodOrder of foodOrders) {
        if (foodOrder.foodID === foodID) {
            return true;
        }
    }

    return false;
}

async function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Middleware Functions
 */

//middleware function
//that checks if you're authenticated
function isUserAuthenticated(req, res, next) {
    if (req.session.authenticated) {
        next();
    } else {
        res.redirect('/login');
    }
}

function isUserAuthenticatedAdmin(req, res, next) {
    if (req.session.authenticated && req.session.role == 1) {
        next();
    } else {
        if(req.session.authenticated) {
            res.redirect('/error');
        } else {
            res.redirect('/login');
        }
    }
}


/**
 * Login Generator Functions
 */

let letters = ['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z'];
let username = '';
let password = '';

function getUserLetters() {
    let letter = letters[Math.ceil(Math.random() * (26))];
    
    let numLetters = Math.ceil(Math.random() *4);
    for(let i = 0; i < numLetters; i++) {
        username = username + letter;
    }
}

function getUserNumbers() {
    let numNums = Math.ceil(Math.random() * 8);
    for(let i = 0; i < numNums; i++) {
        username = username + Math.floor(Math.random() * 10);
    }
}

function generatePassword() {
    let length = Math.ceil(Math.random() *10) + 3;
    for(let i = 0; i < length; i++) {
        if(Math.floor(Math.random()*2) == 0) {
            password = password + Math.floor(Math.random() * 10);
        } else {
            password = password + letters[Math.ceil(Math.random() * (26))];
        }
    }
}

async function generateUser() {
    getUserLetters();
    username = username + "-";
    getUserNumbers();
    generatePassword();

    console.log(password);
    password = await bcrypt.hash(password, 10);


    let createUserSql = `INSERT INTO Login (username, password) 
               VALUES (?, ?)`;
    let params = [username, password];

    const [rows] = await pool.query(createUserSql, params);
}

/**
 * Order Generator Functions
 */

let userId = 0;
let foodList = [];
let uniqueFoodList = [];
let quantityList = [];
let cost = 0;
let orderID = 0;
let foodID = 0;
let quantity = 0;

async function getRandomUserID() {
    //get all userIDs
    let userIdsQuery = 
    `SELECT userID FROM Login 
    WHERE 1`;

    const [ rows ] = await pool.query(userIdsQuery);
    //select a random userid
    const temp = rows[Math.ceil(Math.random() * rows.length)];
    userId = temp.userID;
    console.log(userId);
}

async function getOrderedFoodList() {
    //get a random number of food to order
    let foodsOrderedNum = Math.ceil(Math.random() * 5);

    //get the food table
    let foodQuery = 
    `SELECT * FROM Menu 
    WHERE 1`;

    const [ rows ] = await pool.query(foodQuery);

    //get random foodIDs
    for(let i = 0; i < foodsOrderedNum; i++){
        foodList[i] = rows[Math.floor(Math.random() * rows.length)].foodID;
    } 
    console.log("food list: " + foodList); 
}

async function getConsolidatedFoodList() {
    let unique;
    //set the first unique food as first foodList item
    uniqueFoodList[0] = foodList[0]; 
    if(foodList.length > 1) {
        let index = 1;
        while(index < foodList.length) {
            unique = true;
            for(let i = 0; i < uniqueFoodList.length; i++) {
                if(uniqueFoodList[i] === foodList[index]) {
                    unique = false;
                    break;
                }
            }

            if(unique === true) {
                uniqueFoodList[uniqueFoodList.length] = foodList[index];
            }
            index++;
        }
    }

    console.log("unique food ids: " + uniqueFoodList);

    //go through the entire food list and look for each entry for each unique id, add number of each unique id
    //to the quantity list, indexes correspond to the same index in uniqueFoodList
    for (let i = 0; i < uniqueFoodList.length; i++) {
        quantityList[i] = 0;
        for (let j = 0; j < foodList.length; j++) {
            console.log("foodlistj " + foodList[j]);
            console.log("uniquefoodi " + uniqueFoodList[i]);
            if(foodList[j] === uniqueFoodList[i]) {
                quantityList[i] = quantityList[i] + 1;
                console.log("gret");
            }
        }
    }
    console.log("quantities: " + quantityList);
}

async function getCost() {
    //for each item in the uniqueFoodList, make a query
    for (let i = 0; i < uniqueFoodList.length; i++) {
        let costQuery = 
        `SELECT cost FROM Menu 
        WHERE foodId = ?`;

    let params = [uniqueFoodList[i]];
    const [ rows2 ] = await pool.query(costQuery, params);
    console.log(rows2);
    //cost will be the queried food cost * the correspondig quantity in quantityList
    cost = cost + (rows2[0].cost * quantityList[i]);
    console.log("current cost: " + cost);
    }
}

async function generateOrder() {
    //does all the helper functions
    await getRandomUserID();
    await getOrderedFoodList();
    await getConsolidatedFoodList();
    await getCost();
    console.log(userId);
    console.log(cost);

    // let orderIDQuery = 
    // `SELECT orderID FROM Orders 
    // WHERE 1`;

    // let [ rows3 ] = await pool.query(orderIDQuery);
    // nextOrderId = rows3[rows3.length-1];

    //makes query with all the data we collected
    let createOrderSql = 'INSERT INTO `Order` (userId, cost) VALUES (?, ?)';

    let orderParams = [userId, cost];
    const [ rows3 ] = await pool.query(createOrderSql, orderParams);
    //saves orderId for use with FoodOrders table
    console.log(rows3);
    orderID = rows3.insertId;


    //go through uniqueFoodList, get the ID and quantity 
    for(let i = 0; i < uniqueFoodList.length; i++) {
        foodID = uniqueFoodList[i];
        quantity = quantityList[i];
        //make a query with the unique foodID, its corresponding quantity, and this order's ID
        let createFoodOrderSQL = `INSERT INTO FoodOrders (orderID, foodID, quantity) 
               VALUES (?, ?, ?)`;
        let foodOrderParams = [orderID, foodID, quantity];
        const [ rows4 ] = await pool.query(createFoodOrderSQL, foodOrderParams);
    }

}




app.get('/apiTest', async (req, res) => {
    try {
        const response = await fetch(
            'https://api.noms.sh/v1/foods?page_size=3&q=apple',
            {
                headers: {
                    'X-API-Key': apiKey
                }
            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).send('Unable to retrieve food names');
    }
});


/* 
receives a food search from the customer & send a request to NOMS. 
Then it would send information back to the browser to display the food information on the website.
app.get('/api/foods', async (req, res) => {
    try {
        const search = req.query.search;

        const fetchString =
            `https://api.noms.sh/v1/foods?page_size=5&q=${encodeURIComponent(search)}`;

        const response = await fetch(fetchString, {
            headers: {
                'X-API-Key': apiKey
            }
        });

        const foodData = await response.json();

        res.json(foodData);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: 'Unable to retrieve food information.'
        });
    }
}); 

listFoodData function to get food information from NOMS API and send it to the browser
async function searchFood() {

    const search = document.getElementById('foodSearch').value;

    try {
        const response = await fetch(
            `/api/foods?search=${encodeURIComponent(search)}`
        );

        const foodData = await response.json();

        if (!response.ok) {
            throw new Error('Unable to retrieve food information.');
        }

        listFoodData(foodData);

    } catch (error) {
        console.log(error);

        document.getElementById('foodResults').textContent =
            'Unable to load food information.';
    }
}


function listFoodData(foodData) {

    const results = document.getElementById('foodResults');

    results.innerHTML = '';

    //  assume the API returns an array called foods.

    const foods = foodData.foods;

    if (!foods || foods.length === 0) {
        results.textContent = 'No foods found.';
        return;
    }

    for (let food of foods) {

        const foodItem = document.createElement('div');

        const foodName = document.createElement('h3');
        foodName.textContent = food.name;

        foodItem.appendChild(foodName);
        results.appendChild(foodItem);
    }
}
*/

app.get('/menu', isUserAuthenticated, async (req, res) => {
    try {
        let query = 'SELECT * FROM Menu';
        const [rows] = await pool.query(query);

        console.log(rows);

        res.render('menu.ejs', { menu: rows });

    } catch (error) {
        console.error("MENU ERROR:", error);
        res.status(500).send('Unable to load menu');
    }
});

app.listen(3000, ()=>
    {
    console.log("Express server running")})



