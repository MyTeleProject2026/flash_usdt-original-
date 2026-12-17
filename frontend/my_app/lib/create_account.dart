import 'package:flutter/foundation.dart' show kIsWeb, defaultTargetPlatform;
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:my_app/bottomnavigationbar.dart';
import 'package:my_app/provider/authprovider.dart';
import 'package:provider/provider.dart';

class CreateAccountScreen extends StatefulWidget {
  @override
  State<CreateAccountScreen> createState() => _CreateAccountScreenState();
}

class _CreateAccountScreenState extends State<CreateAccountScreen> {
  TextEditingController email = TextEditingController();
  TextEditingController name = TextEditingController();
  TextEditingController password = TextEditingController();

  @override
  Widget build(BuildContext context) {
    final bool isIOS = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return isIOS
        ? CupertinoPageScaffold(
            navigationBar: CupertinoNavigationBar(
              middle: Text('Create Account'),
            ),
            child: _buildForm(context, isIOS),
          )
        : Scaffold(
            appBar: AppBar(
              title: Text('Create Account'),
            ),
            body: _buildForm(context, isIOS),
          );
  }

  Widget _buildForm(BuildContext context, bool isIOS) {
    final Authprovider = Provider.of<authprovider>(context, listen: false);
    return Padding(
      padding: const EdgeInsets.all(16.0),
      child: Consumer<authprovider>(
        builder: (context, registrationModel, child) {
          return Form(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Name',
                        keyboardType: TextInputType.name,
                        controller: name,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Name',
                          border: OutlineInputBorder(),
                        ),
                        keyboardType: TextInputType.name,
                        controller: name,
                      ),
                SizedBox(height: 16),
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Email',
                        keyboardType: TextInputType.emailAddress,
                        controller: email,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Email',
                          border: OutlineInputBorder(),
                        ),
                        keyboardType: TextInputType.emailAddress,
                        controller: email,
                      ),
                SizedBox(height: 16),
                isIOS
                    ? CupertinoTextFormFieldRow(
                        placeholder: 'Password',
                        obscureText: true,
                        controller: password,
                      )
                    : TextFormField(
                        decoration: InputDecoration(
                          labelText: 'Password',
                          border: OutlineInputBorder(),
                        ),
                        obscureText: true,
                        controller: password,
                      ),
                SizedBox(height: 32),
                isIOS
                    ? Authprovider.isLoading
                        ? CupertinoActivityIndicator()
                        : CupertinoButton.filled(
                            onPressed: () async {
                              await Authprovider.register(name.text, email.text, password.text).then((_) {
                                Get.to(() => HomePage());
                              }).catchError((error) {
                                ScaffoldMessenger.of(context)
                                    .showSnackBar(SnackBar(content: Text(error.toString())));
                              });
                            },
                            child: Text('Create Account'),
                          )
                    : Authprovider.isLoading
                        ? CircularProgressIndicator()
                        : ElevatedButton(
                            onPressed: () async {
                              await Authprovider.register(name.text, email.text, password.text).then((_) {}).catchError((error) {
                                ScaffoldMessenger.of(context)
                                    .showSnackBar(SnackBar(content: Text(error.toString())));
                              });
                            },
                            child: Text('Create Account'),
                          ),
              ],
            ),
          );
        },
      ),
    );
  }
}
